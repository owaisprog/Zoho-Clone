-- P5.19/P5.27 isolated synthetic fixture. Shared access is read-only and explicit.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database()<>'zoho_clone_synthetic_ci' OR current_user<>'demo_ci'
 OR NOT (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)
 OR to_regclass('p5_ci.bulk_jobs') IS NULL THEN RAISE EXCEPTION 'P5_DISPOSABLE_ONLY'; END IF;
END $$;
CREATE TABLE p5_ci.activity_details(
 organization_id uuid NOT NULL,activity_id uuid NOT NULL,duration_minutes integer NOT NULL CHECK(duration_minutes BETWEEN 1 AND 480),
 outcome text NOT NULL CHECK(outcome IN ('COMPLETED','NO_ANSWER','RESCHEDULED')),
 PRIMARY KEY(organization_id,activity_id),FOREIGN KEY(organization_id,activity_id) REFERENCES p5_ci.activities(organization_id,id)
);
CREATE TABLE p5_ci.record_shares(
 organization_id uuid NOT NULL,lead_id uuid NOT NULL,recipient_id uuid NOT NULL,active boolean NOT NULL,revision integer NOT NULL CHECK(revision BETWEEN 0 AND 1000000),
 PRIMARY KEY(organization_id,lead_id,recipient_id),
 FOREIGN KEY(organization_id,lead_id) REFERENCES p5_ci.leads(organization_id,id),
 FOREIGN KEY(organization_id,recipient_id) REFERENCES platform_stage.memberships(organization_id,user_id)
);
CREATE TABLE p5_ci.share_events(
 organization_id uuid NOT NULL,request_id uuid NOT NULL,lead_id uuid NOT NULL,recipient_id uuid NOT NULL,actor_id uuid NOT NULL,active boolean NOT NULL,revision integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(organization_id,request_id),UNIQUE(organization_id,lead_id,recipient_id,revision),
 FOREIGN KEY(organization_id,lead_id,recipient_id) REFERENCES p5_ci.record_shares(organization_id,lead_id,recipient_id),
 FOREIGN KEY(organization_id,actor_id) REFERENCES platform_stage.memberships(organization_id,user_id)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['activity_details','record_shares','share_events'] LOOP
 EXECUTE format('ALTER TABLE p5_ci.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE p5_ci.%I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE p5_ci.%I OWNER TO p4_stage_owner',t);
 EXECUTE format('REVOKE ALL ON p5_ci.%I FROM PUBLIC,p5_ci_runtime',t);
 EXECUTE format('GRANT SELECT,INSERT ON p5_ci.%I TO p5_ci_definer',t);
 EXECUTE format('CREATE POLICY access_read ON p5_ci.%I FOR SELECT TO p5_ci_definer USING(true)',t);
 EXECUTE format('CREATE POLICY access_insert ON p5_ci.%I FOR INSERT TO p5_ci_definer WITH CHECK(true)',t);
 IF t='record_shares' THEN
 EXECUTE format('CREATE POLICY access_update ON p5_ci.%I FOR UPDATE TO p5_ci_definer USING(true) WITH CHECK(true)',t);
 ELSE
 EXECUTE format('CREATE TRIGGER access_immutable BEFORE UPDATE OR DELETE ON p5_ci.%I FOR EACH ROW EXECUTE FUNCTION platform_stage.grant_audit_immutable()',t);
 END IF;
 END LOOP;
END $$;
GRANT UPDATE(active,revision) ON p5_ci.record_shares TO p5_ci_definer;
CREATE FUNCTION p5_ci.share_recipient_active(p_org uuid,p_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT current_database()='zoho_clone_synthetic_ci' AND session_user='p5_ci_runtime' AND EXISTS(
 SELECT 1 FROM platform_stage.memberships m JOIN platform_stage.users u ON u.id=m.user_id AND u.active
 JOIN platform_stage.sales_grants g ON g.organization_id=m.organization_id AND g.user_id=m.user_id AND g.role_code='SALES_REP' AND g.active
 WHERE m.organization_id=p_org AND m.user_id=p_user AND m.active AND m.role='MEMBER')
$$;
GRANT CREATE ON SCHEMA p5_ci TO p4_stage_lookup,p5_ci_definer;
ALTER FUNCTION p5_ci.share_recipient_active(uuid,uuid) OWNER TO p4_stage_lookup;
REVOKE CREATE ON SCHEMA p5_ci FROM p4_stage_lookup;
REVOKE ALL ON FUNCTION p5_ci.share_recipient_active(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p5_ci.share_recipient_active(uuid,uuid) TO p5_ci_definer;
CREATE FUNCTION p5_ci.share_admin(p_issuer text,p_subject text,p_org uuid,p_id uuid) RETURNS uuid LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
 DECLARE who record; l p5_ci.leads%ROWTYPE;
 BEGIN
 SELECT * INTO who FROM p5_ci.actor(p_issuer,p_subject,p_org);
 IF NOT FOUND OR NOT who.manager OR NOT EXISTS(SELECT 1 FROM p5_ci.pipeline_admin_grants g WHERE g.organization_id=p_org AND g.user_id=who.actor_id AND g.active) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 l:=p5_ci.rules_visible_lead(p_issuer,p_subject,p_org,p_id);
 RETURN who.actor_id;
 END $$;
CREATE FUNCTION p5_ci.read_record_access(p_issuer text,p_subject text,p_org uuid,p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 DECLARE who record;l p5_ci.leads%ROWTYPE;scope text;admin_ok boolean;shares jsonb:='[]';events jsonb:='[]';
 BEGIN
 IF current_setting('transaction_read_only')<>'on' THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO who FROM p5_ci.actor(p_issuer,p_subject,p_org);
 IF NOT FOUND OR NOT(who.rep OR who.manager) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO l FROM p5_ci.leads x WHERE x.organization_id=p_org AND x.id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='P5004'; END IF;
 IF who.rep AND l.owner_id=who.actor_id THEN scope:='OWN';
 ELSIF l.team_id IS NOT NULL AND platform_stage.team_membership_check(p_issuer,p_subject,p_org,l.team_id) THEN scope:='TEAM';
 ELSIF who.rep AND p5_ci.share_recipient_active(p_org,who.actor_id) AND EXISTS(SELECT 1 FROM p5_ci.record_shares s WHERE s.organization_id=p_org AND s.lead_id=p_id AND s.recipient_id=who.actor_id AND s.active) THEN scope:='SHARED';
 ELSE RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='P5004'; END IF;
 admin_ok:=scope<>'SHARED' AND who.manager AND EXISTS(SELECT 1 FROM p5_ci.pipeline_admin_grants g WHERE g.organization_id=p_org AND g.user_id=who.actor_id AND g.active);
 IF admin_ok THEN
 SELECT coalesce(jsonb_agg(jsonb_build_object('recipientId',s.recipient_id,'active',s.active,'revision',s.revision,'eligible',p5_ci.share_recipient_active(p_org,s.recipient_id)) ORDER BY s.recipient_id),'[]'::jsonb) INTO shares FROM (SELECT * FROM p5_ci.record_shares WHERE organization_id=p_org AND lead_id=p_id ORDER BY recipient_id LIMIT 20) s;
 SELECT coalesce(jsonb_agg(jsonb_build_object('recipientId',e.recipient_id,'actorId',e.actor_id,'active',e.active,'revision',e.revision,'requestId',e.request_id) ORDER BY e.created_at DESC,e.request_id),'[]'::jsonb) INTO events FROM (SELECT * FROM p5_ci.share_events WHERE organization_id=p_org AND lead_id=p_id ORDER BY created_at DESC,request_id LIMIT 20) e;
 END IF;
 RETURN jsonb_build_object('lead',p5_ci.project(l),'access',scope,'canManage',admin_ok,'shares',shares,'events',events);
 END $$;
CREATE FUNCTION p5_ci.write_record_share(p_issuer text,p_subject text,p_org uuid,p_id uuid,p_recipient uuid,p_request uuid,p_active boolean,p_expected integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
 DECLARE actor uuid;s p5_ci.record_shares%ROWTYPE;e p5_ci.share_events%ROWTYPE;rev integer;
 BEGIN
 IF current_setting('transaction_isolation')<>'serializable' THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 actor:=p5_ci.share_admin(p_issuer,p_subject,p_org,p_id);
 IF p_recipient IS NULL OR p_request IS NULL OR substring(p_request::text from 15 for 1)<>'4' OR substring(p_request::text from 20 for 1) NOT IN ('8','9','a','b') OR p_active IS NULL OR p_expected IS NULL OR p_expected NOT BETWEEN -1 AND 999999 THEN RAISE EXCEPTION 'P5_INVALID' USING ERRCODE='22023'; END IF;
 IF p_active AND NOT p5_ci.share_recipient_active(p_org,p_recipient) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO s FROM p5_ci.record_shares WHERE organization_id=p_org AND lead_id=p_id AND recipient_id=p_recipient;
 rev:=coalesce(s.revision,-1);
 SELECT * INTO e FROM p5_ci.share_events WHERE organization_id=p_org AND request_id=p_request;
 IF FOUND THEN
 IF e.actor_id<>actor OR e.lead_id<>p_id OR e.recipient_id<>p_recipient OR e.active<>p_active OR e.revision<>p_expected+1 OR rev<>e.revision THEN RAISE EXCEPTION 'P5_CONFLICT' USING ERRCODE='23505'; END IF;
 RETURN jsonb_build_object('revision',rev);
 END IF;
 IF rev<>p_expected OR (rev=-1 AND NOT p_active) OR (rev>=0 AND s.active=p_active) THEN RAISE EXCEPTION 'P5_CONFLICT' USING ERRCODE='23505'; END IF;
 IF rev=-1 AND (SELECT count(*) FROM p5_ci.record_shares WHERE organization_id=p_org AND lead_id=p_id)>=20 THEN RAISE EXCEPTION 'P5_QUOTA' USING ERRCODE='42501'; END IF;
 INSERT INTO p5_ci.record_shares VALUES(p_org,p_id,p_recipient,p_active,p_expected+1) ON CONFLICT(organization_id,lead_id,recipient_id) DO UPDATE SET active=EXCLUDED.active,revision=EXCLUDED.revision;
 INSERT INTO p5_ci.share_events(organization_id,request_id,lead_id,recipient_id,actor_id,active,revision) VALUES(p_org,p_request,p_id,p_recipient,actor,p_active,p_expected+1);
 RETURN jsonb_build_object('revision',p_expected+1);
 END $$;
CREATE FUNCTION p5_ci.read_call_details(p_issuer text,p_subject text,p_org uuid,p_deal uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 DECLARE who record; result jsonb;
 BEGIN
 IF current_setting('transaction_read_only')<>'on' THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO who FROM p5_ci.actor(p_issuer,p_subject,p_org);
 IF NOT FOUND OR NOT(who.rep OR who.manager) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 IF NOT p5_ci.activity_access(p_issuer,p_subject,p_org,p_deal) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='P5004'; END IF;
 SELECT coalesce(jsonb_agg(row_data ORDER BY id),'[]'::jsonb) INTO result FROM
 (SELECT a.id,jsonb_build_object('activity',p5_ci.activity_projection(a),'duration',d.duration_minutes,'outcome',d.outcome) AS row_data
 FROM p5_ci.activities a JOIN p5_ci.activity_details d ON d.organization_id=a.organization_id AND d.activity_id=a.id
 WHERE a.organization_id=p_org AND a.deal_id=p_deal ORDER BY a.id LIMIT 20) q;
 RETURN result;
 END $$;
CREATE FUNCTION p5_ci.write_call_details(p_issuer text,p_subject text,p_org uuid,p_deal uuid,p_id uuid,p_kind text,p_title text,p_duration integer,p_outcome text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
 DECLARE activity jsonb; d p5_ci.activity_details%ROWTYPE;
 BEGIN
 IF current_setting('transaction_isolation')<>'serializable' THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('CALL','MEETING') OR p_duration IS NULL OR p_duration NOT BETWEEN 1 AND 480 OR p_outcome IS NULL OR p_outcome NOT IN ('COMPLETED','NO_ANSWER','RESCHEDULED') THEN RAISE EXCEPTION 'P5_INVALID' USING ERRCODE='22023'; END IF;
 activity:=p5_ci.write_activity(p_issuer,p_subject,p_org,p_deal,p_id,p_kind,p_title,NULL);
 INSERT INTO p5_ci.activity_details VALUES(p_org,p_id,p_duration,p_outcome) ON CONFLICT DO NOTHING;
 SELECT * INTO d FROM p5_ci.activity_details WHERE organization_id=p_org AND activity_id=p_id;
 IF d.duration_minutes<>p_duration OR d.outcome<>p_outcome THEN RAISE EXCEPTION 'P5_CONFLICT' USING ERRCODE='23505'; END IF;
 RETURN jsonb_build_object('activity',activity,'duration',d.duration_minutes,'outcome',d.outcome);
 END $$;
ALTER FUNCTION p5_ci.read_record_access(text,text,uuid,uuid) OWNER TO p5_ci_definer;
REVOKE ALL ON FUNCTION p5_ci.read_record_access(text,text,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p5_ci.read_record_access(text,text,uuid,uuid) TO p5_ci_runtime;
ALTER FUNCTION p5_ci.write_record_share(text,text,uuid,uuid,uuid,uuid,boolean,integer) OWNER TO p5_ci_definer;
REVOKE ALL ON FUNCTION p5_ci.write_record_share(text,text,uuid,uuid,uuid,uuid,boolean,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p5_ci.write_record_share(text,text,uuid,uuid,uuid,uuid,boolean,integer) TO p5_ci_runtime;
ALTER FUNCTION p5_ci.read_call_details(text,text,uuid,uuid) OWNER TO p5_ci_definer;
REVOKE ALL ON FUNCTION p5_ci.read_call_details(text,text,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p5_ci.read_call_details(text,text,uuid,uuid) TO p5_ci_runtime;
ALTER FUNCTION p5_ci.write_call_details(text,text,uuid,uuid,uuid,text,text,integer,text) OWNER TO p5_ci_definer;
REVOKE ALL ON FUNCTION p5_ci.write_call_details(text,text,uuid,uuid,uuid,text,text,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p5_ci.write_call_details(text,text,uuid,uuid,uuid,text,text,integer,text) TO p5_ci_runtime;
REVOKE CREATE ON SCHEMA p5_ci FROM p5_ci_definer;
REVOKE ALL ON FUNCTION p5_ci.share_admin(text,text,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p5_ci.share_admin(text,text,uuid,uuid) TO p5_ci_definer;
COMMIT;
