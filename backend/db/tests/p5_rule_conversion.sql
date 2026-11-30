-- P5 remediation 2: manager-triggered rule execution and scoped linked conversion.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database()<>'zoho_clone_synthetic_ci' OR current_user<>'demo_ci'
 OR NOT (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)
 OR to_regprocedure('p5_ci.read_shell_context(text,text,uuid)') IS NULL THEN RAISE EXCEPTION 'P5_DISPOSABLE_ONLY'; END IF;
END $$;
CREATE TABLE p5_ci.assignment_runs(
 organization_id uuid NOT NULL,request_id uuid NOT NULL,lead_id uuid NOT NULL,actor_id uuid NOT NULL,
 target_id uuid NOT NULL,lead_revision integer NOT NULL,rule_revision integer NOT NULL,
 choice text NOT NULL CHECK(choice IN ('PRIMARY','FALLBACK')),
 PRIMARY KEY(organization_id,request_id),FOREIGN KEY(organization_id,request_id) REFERENCES p5_ci.lead_events(organization_id,request_id),
 FOREIGN KEY(organization_id,lead_id) REFERENCES p5_ci.leads(organization_id,id),
 FOREIGN KEY(organization_id,actor_id) REFERENCES platform_stage.memberships(organization_id,user_id),
 FOREIGN KEY(organization_id,target_id) REFERENCES platform_stage.memberships(organization_id,user_id)
);
ALTER TABLE p5_ci.assignment_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE p5_ci.assignment_runs FORCE ROW LEVEL SECURITY;
ALTER TABLE p5_ci.assignment_runs OWNER TO p4_stage_owner;
REVOKE ALL ON p5_ci.assignment_runs FROM PUBLIC,p5_ci_runtime;
GRANT SELECT,INSERT ON p5_ci.assignment_runs TO p5_ci_definer;
CREATE POLICY assignment_run_read ON p5_ci.assignment_runs FOR SELECT TO p5_ci_definer USING(true);
CREATE POLICY assignment_run_insert ON p5_ci.assignment_runs FOR INSERT TO p5_ci_definer WITH CHECK(true);
CREATE TRIGGER assignment_run_immutable BEFORE UPDATE OR DELETE ON p5_ci.assignment_runs FOR EACH ROW EXECUTE FUNCTION platform_stage.grant_audit_immutable();
CREATE FUNCTION p5_ci.run_assignment_rule(p_issuer text,p_subject text,p_org uuid,p_id uuid,p_request uuid,p_revision integer,p_rule_revision integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
 DECLARE who record;l p5_ci.leads%ROWTYPE;r p5_ci.lead_assignment_rules%ROWTYPE;prev p5_ci.assignment_runs%ROWTYPE;target uuid;choice text;result jsonb;
 BEGIN
 IF current_setting('transaction_isolation')<>'serializable' THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO who FROM p5_ci.actor(p_issuer,p_subject,p_org);
 IF NOT FOUND OR NOT who.manager THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 IF p_request IS NULL OR substring(p_request::text from 15 for 1)<>'4' OR substring(p_request::text from 20 for 1) NOT IN ('8','9','a','b') OR p_revision IS NULL OR p_revision NOT BETWEEN 0 AND 999999 OR p_rule_revision IS NULL OR p_rule_revision NOT BETWEEN 0 AND 1000000 THEN RAISE EXCEPTION 'P5_INVALID' USING ERRCODE='22023'; END IF;
 SELECT * INTO l FROM p5_ci.leads x WHERE x.organization_id=p_org AND x.id=p_id AND x.team_id IS NOT NULL AND platform_stage.team_membership_check(p_issuer,p_subject,p_org,x.team_id) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='P5004'; END IF;
 SELECT * INTO prev FROM p5_ci.assignment_runs x WHERE x.organization_id=p_org AND x.request_id=p_request;
 IF FOUND THEN
  IF prev.actor_id<>who.actor_id OR prev.lead_id<>p_id OR prev.lead_revision<>p_revision OR prev.rule_revision<>p_rule_revision OR l.revision<>p_revision+1 OR l.owner_id<>prev.target_id THEN RAISE EXCEPTION 'P5_CONFLICT' USING ERRCODE='23505'; END IF;
  IF NOT EXISTS(SELECT 1 FROM p5_ci.eligible_assignees(p_org,l.team_id,who.actor_id,NULL,prev.target_id)) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('outcome','replay','lead',p5_ci.project(l),'targetId',prev.target_id,'choice',prev.choice);
 END IF;
 IF l.revision<>p_revision OR l.status IN ('LOST','CONVERTED') OR EXISTS(SELECT 1 FROM p5_ci.lead_events e WHERE e.organization_id=p_org AND e.request_id=p_request) THEN RAISE EXCEPTION 'P5_CONFLICT' USING ERRCODE='23505'; END IF;
 SELECT * INTO r FROM p5_ci.lead_assignment_rules x WHERE x.organization_id=p_org AND x.team_id=l.team_id AND x.source=l.source FOR SHARE;
 IF NOT FOUND OR r.revision<>p_rule_revision THEN RAISE EXCEPTION 'P5_CONFLICT' USING ERRCODE='23505'; END IF;
 SELECT e.user_id INTO target FROM p5_ci.eligible_assignees(p_org,l.team_id,who.actor_id,NULL,r.primary_id) e WHERE e.user_id<>l.owner_id;
 choice:='PRIMARY';
 IF target IS NULL THEN
 SELECT e.user_id INTO target FROM p5_ci.eligible_assignees(p_org,l.team_id,who.actor_id,NULL,r.fallback_id) e WHERE e.user_id<>l.owner_id;choice:='FALLBACK';
 END IF;
 IF target IS NULL THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 result:=p5_ci.assign_lead(p_issuer,p_subject,p_org,p_id,p_request,p_revision,target);
 IF result->>'outcome'<>'applied' THEN RAISE EXCEPTION 'P5_CONFLICT' USING ERRCODE='23505'; END IF;
 INSERT INTO p5_ci.assignment_runs VALUES(p_org,p_request,p_id,who.actor_id,target,p_revision,p_rule_revision,choice);
 RETURN result||jsonb_build_object('targetId',target,'choice',choice);
 END $$;
CREATE FUNCTION p5_ci.convert_linked_lead(p_issuer text,p_subject text,p_org uuid,p_id uuid,p_request uuid,p_expected integer,p_account uuid,p_contact uuid,p_deal uuid,p_name text,p_industry text,p_title text,p_mode text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
 DECLARE who record; l p5_ci.leads%ROWTYPE; receipt p5_ci.conversions%ROWTYPE; fingerprint text; ident uuid;
 BEGIN
 IF current_setting('transaction_isolation')<>'serializable' THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO who FROM p5_ci.actor(p_issuer,p_subject,p_org);
 IF NOT FOUND OR NOT who.rep THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM p5_ci.stage_edit_grants g WHERE g.organization_id=p_org AND g.user_id=who.actor_id AND g.active) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 FOREACH ident IN ARRAY ARRAY[p_id,p_request,p_account,p_contact,p_deal] LOOP
  IF ident IS NULL OR substring(ident::text from 15 for 1)<>'4' OR substring(ident::text from 20 for 1) NOT IN ('8','9','a','b') THEN RAISE EXCEPTION 'P5_INVALID' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF p_mode IS NULL OR p_mode NOT IN ('LINK_ACCOUNT','LINK_BOTH') OR p_expected IS NULL OR p_expected<0 OR p_expected>=1000000 OR p_name IS NULL OR p_name !~ '^Demo [A-Za-z][A-Za-z0-9 .-]{2,74}$'
 OR p_industry IS NULL OR p_industry NOT IN ('SERVICES','RETAIL','TECHNOLOGY','OTHER') OR p_title IS NULL OR p_title !~ '^Demo [A-Za-z][A-Za-z0-9 &.-]{2,74}$' THEN RAISE EXCEPTION 'P5_INVALID' USING ERRCODE='22023'; END IF;
 SELECT * INTO l FROM p5_ci.leads x WHERE x.organization_id=p_org AND x.id=p_id AND x.owner_id=who.actor_id AND (x.team_id IS NULL OR platform_stage.team_membership_check(p_issuer,p_subject,p_org,x.team_id)) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='P5004'; END IF;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(p_id,p_expected,p_account,p_contact,p_deal,p_name,p_industry,p_title,p_mode)::text,'UTF8')),'hex');
 SELECT * INTO receipt FROM p5_ci.conversions WHERE organization_id=p_org AND lead_id=p_id;
 IF FOUND THEN
  IF receipt.actor_id<>who.actor_id OR receipt.request_id<>p_request OR receipt.digest<>fingerprint OR l.status<>'CONVERTED' THEN RAISE EXCEPTION 'P5_CONFLICT' USING ERRCODE='23505'; END IF;
  IF NOT p5_ci.deal_links_visible(p_issuer,p_subject,p_org,receipt.account_id,receipt.contact_id) OR NOT p5_ci.account_visible(p_issuer,p_subject,p_org,receipt.account_id) OR NOT EXISTS(SELECT 1 FROM p5_ci.contacts c WHERE c.organization_id=p_org AND c.id=receipt.contact_id AND c.owner_id=who.actor_id AND c.account_id=receipt.account_id)
  OR NOT EXISTS(SELECT 1 FROM p5_ci.deals d WHERE d.organization_id=p_org AND d.id=receipt.deal_id AND d.owner_id=who.actor_id AND d.account_id=receipt.account_id AND d.contact_id=receipt.contact_id) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('outcome','replay','receipt',p5_ci.conversion_projection(receipt));
 END IF;
 IF l.status<>'QUALIFIED' OR l.revision<>p_expected THEN RAISE EXCEPTION 'P5_CONFLICT' USING ERRCODE='23505'; END IF;
 -- Reuse only self-owned matching account/contact, never mutate an existing record.
 IF NOT EXISTS(SELECT 1 FROM p5_ci.accounts a WHERE a.organization_id=p_org AND a.id=p_account AND a.owner_id=who.actor_id AND lower(a.name)=lower(l.company_name) AND p5_ci.account_visible(p_issuer,p_subject,p_org,a.id)) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='P5004'; END IF;
 IF p_mode='LINK_BOTH' THEN
  IF NOT EXISTS(SELECT 1 FROM p5_ci.contacts c WHERE c.organization_id=p_org AND c.id=p_contact AND c.owner_id=who.actor_id AND c.account_id=p_account AND c.email=l.contact_email AND p5_ci.deal_links_visible(p_issuer,p_subject,p_org,p_account,p_contact)) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='P5004'; END IF;
 ELSE
  IF EXISTS(SELECT 1 FROM p5_ci.contacts c WHERE c.organization_id=p_org AND c.account_id=p_account AND c.email=l.contact_email AND NOT EXISTS(SELECT 1 FROM p5_ci.merge_audit m WHERE m.organization_id=p_org AND m.source_id=c.id)) THEN RAISE EXCEPTION 'P5_CONFLICT' USING ERRCODE='23505'; END IF;
  INSERT INTO p5_ci.contacts(organization_id,id,owner_id,display_name,email,account_id) VALUES(p_org,p_contact,who.actor_id,p_name,l.contact_email,p_account);
  INSERT INTO p5_ci.contact_events(organization_id,request_id,contact_id,actor_id,action,revision,digest) VALUES(p_org,p_request,p_contact,who.actor_id,'CREATED',0,fingerprint);
 END IF;
 INSERT INTO p5_ci.deals(organization_id,id,owner_id,account_id,contact_id,title) VALUES(p_org,p_deal,who.actor_id,p_account,p_contact,p_title);
 INSERT INTO p5_ci.deal_events(organization_id,request_id,deal_id,actor_id,action,revision,digest) VALUES(p_org,p_request,p_deal,who.actor_id,'CREATED',0,fingerprint);
 UPDATE p5_ci.leads SET status='CONVERTED',revision=revision+1 WHERE organization_id=p_org AND id=p_id RETURNING * INTO l;
 INSERT INTO p5_ci.lead_events(organization_id,request_id,lead_id,actor_id,action,revision,request_digest,previous_status,next_status)
 VALUES(p_org,p_request,p_id,who.actor_id,'CONVERTED',l.revision,fingerprint,'QUALIFIED','CONVERTED');
 INSERT INTO p5_ci.conversions(organization_id,lead_id,request_id,actor_id,account_id,contact_id,deal_id,revision,digest)
 VALUES(p_org,p_id,p_request,who.actor_id,p_account,p_contact,p_deal,l.revision,fingerprint) RETURNING * INTO receipt;
 RETURN jsonb_build_object('outcome','converted','receipt',p5_ci.conversion_projection(receipt));
 END $$;
GRANT CREATE ON SCHEMA p5_ci TO p5_ci_definer;
ALTER FUNCTION p5_ci.run_assignment_rule(text,text,uuid,uuid,uuid,integer,integer) OWNER TO p5_ci_definer;
ALTER FUNCTION p5_ci.convert_linked_lead(text,text,uuid,uuid,uuid,integer,uuid,uuid,uuid,text,text,text,text) OWNER TO p5_ci_definer;
REVOKE CREATE ON SCHEMA p5_ci FROM p5_ci_definer;
REVOKE ALL ON FUNCTION p5_ci.run_assignment_rule(text,text,uuid,uuid,uuid,integer,integer),p5_ci.convert_linked_lead(text,text,uuid,uuid,uuid,integer,uuid,uuid,uuid,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p5_ci.run_assignment_rule(text,text,uuid,uuid,uuid,integer,integer),p5_ci.convert_linked_lead(text,text,uuid,uuid,uuid,integer,uuid,uuid,uuid,text,text,text,text) TO p5_ci_runtime;
COMMIT;
