-- Phase 2 C2.2: one skill catalogue across Ceempod (docs/phase2/C2_2_UNIFIED_SKILLS.md).
--
-- private.onboarding_list('skills') is the single authoritative list. Every skill rule reads it:
--   D1   public.learning_goals.focus_skill and public.evidence.skill (check constraints)
--   D3   private.skill_level_events.skill (check) and private.levels_json (one row per catalogue skill)
--   E2a  private.pods.focus_skills (private.choices_ok(focus_skills, 'skills'); 1 to 3 skills, unchanged)
--   C2.1 public.member_skills.skill and save_my_skills, through private.skill_catalogue(), now an alias of this list
-- This migration adds 'product' (Product management) and 'business' (Business and entrepreneurship) to it.
--
-- Additive only. No key is renamed and no row is changed: every stored goal, evidence item, reviewed level, Pod focus
-- skill and self-assessment uses one of the 8 original keys, which stay valid. No reviewed level is created: the new
-- skills start at Exploring like every other skill, and only rise through the existing review process (D3).
-- Self-assessed levels are not converted. Review rules, conflict checks, appeals and one-step progression are unchanged.
--
-- Reversal (not automatic): redefine the 'skills' list without the two keys, and private.skill_catalogue() as before,
-- only after confirming no row uses 'product' or 'business' (the check constraints would no longer hold for them).

create or replace function private.onboarding_list(p_list text) returns text[]
  language sql immutable parallel safe set search_path = '' as $$
  select case p_list
    when 'intents' then array['learn_skills', 'join_pod', 'start_venture']
    when 'experience' then array['just_starting', 'some_basics', 'comfortable', 'experienced']
    -- C2.2: the one skill catalogue. The 8 original keys, unchanged and in order, then product and business.
    when 'skills' then array['writing', 'design', 'front_end', 'back_end', 'data', 'research', 'marketing', 'project_help',
                            'product', 'business']
    when 'learning' then array['user_research', 'product_design', 'data_analysis', 'building_apps', 'leading_team']
    when 'interests' then array['local_markets', 'health', 'education', 'farming', 'climate']
    when 'hours' then array['3_5', '5_8', '8_12', '12_plus']
    when 'free_times' then array['weekday_mornings', 'weekday_evenings', 'weekends']
    when 'countries' then array[
      'AD','AE','AF','AG','AI','AL','AM','AO','AQ','AR','AS','AT','AU','AW','AX','AZ','BA','BB','BD','BE','BF',
      'BG','BH','BI','BJ','BL','BM','BN','BO','BQ','BR','BS','BT','BV','BW','BY','BZ','CA','CC','CD','CF','CG',
      'CH','CI','CK','CL','CM','CN','CO','CR','CU','CV','CW','CX','CY','CZ','DE','DJ','DK','DM','DO','DZ','EC',
      'EE','EG','EH','ER','ES','ET','FI','FJ','FK','FM','FO','FR','GA','GB','GD','GE','GF','GG','GH','GI','GL',
      'GM','GN','GP','GQ','GR','GS','GT','GU','GW','GY','HK','HM','HN','HR','HT','HU','ID','IE','IL','IM','IN',
      'IO','IQ','IR','IS','IT','JE','JM','JO','JP','KE','KG','KH','KI','KM','KN','KP','KR','KW','KY','KZ','LA',
      'LB','LC','LI','LK','LR','LS','LT','LU','LV','LY','MA','MC','MD','ME','MF','MG','MH','MK','ML','MM','MN',
      'MO','MP','MQ','MR','MS','MT','MU','MV','MW','MX','MY','MZ','NA','NC','NE','NF','NG','NI','NL','NO','NP',
      'NR','NU','NZ','OM','PA','PE','PF','PG','PH','PK','PL','PM','PN','PR','PS','PT','PW','PY','QA','RE','RO',
      'RS','RU','RW','SA','SB','SC','SD','SE','SG','SH','SI','SJ','SK','SL','SM','SN','SO','SR','SS','ST','SV',
      'SX','SY','SZ','TC','TD','TF','TG','TH','TJ','TK','TL','TM','TN','TO','TR','TT','TV','TW','TZ','UA','UG',
      'UM','US','UY','UZ','VA','VC','VE','VG','VI','VN','VU','WF','WS','YE','YT','ZA','ZM','ZW']
  end
$$;
revoke all on function private.onboarding_list(text) from public, anon, authenticated, service_role;

-- C2.1's catalogue is now the shared list: one definition, nothing to keep in step.
create or replace function private.skill_catalogue() returns text[]
  language sql immutable parallel safe set search_path = '' as $$
  select private.onboarding_list('skills')
$$;
revoke all on function private.skill_catalogue() from public, anon, authenticated, service_role;
