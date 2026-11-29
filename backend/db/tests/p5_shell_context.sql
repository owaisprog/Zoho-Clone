-- P5 remediation 1: permission-aware synthetic CRM shell capabilities.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database()<>'zoho_clone_synthetic_ci' OR current_user<>'demo_ci'
 OR NOT (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)
 OR to_regclass('p5_ci.import_grants') IS NULL THEN RAISE EXCEPTION 'P5_DISPOSABLE_ONLY'; END IF;
END $$;
CREATE FUNCTION p5_ci.read_shell_context(p_issuer text,p_subject text,p_org uuid) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 DECLARE who record;
 BEGIN
 IF current_setting('transaction_read_only')<>'on' THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO who FROM p5_ci.actor(p_issuer,p_subject,p_org);
 IF NOT FOUND OR NOT(who.rep OR who.manager) THEN RAISE EXCEPTION 'P5_DENIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('organizationId',p_org,'rep',who.rep,'manager',who.manager,
 'admin',who.manager AND EXISTS(SELECT 1 FROM p5_ci.pipeline_admin_grants g WHERE g.organization_id=p_org AND g.user_id=who.actor_id AND g.active),
 'canImport',who.rep AND EXISTS(SELECT 1 FROM p5_ci.import_grants g WHERE g.organization_id=p_org AND g.user_id=who.actor_id AND g.active),
 'canExport',EXISTS(SELECT 1 FROM p5_ci.bulk_grants g WHERE g.organization_id=p_org AND g.user_id=who.actor_id AND g.can_export),
 'canBulk',EXISTS(SELECT 1 FROM p5_ci.bulk_grants g WHERE g.organization_id=p_org AND g.user_id=who.actor_id AND g.can_bulk));
 END $$;
GRANT CREATE ON SCHEMA p5_ci TO p5_ci_definer;
ALTER FUNCTION p5_ci.read_shell_context(text,text,uuid) OWNER TO p5_ci_definer;
REVOKE CREATE ON SCHEMA p5_ci FROM p5_ci_definer;
REVOKE ALL ON FUNCTION p5_ci.read_shell_context(text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION p5_ci.read_shell_context(text,text,uuid) TO p5_ci_runtime;
COMMIT;
