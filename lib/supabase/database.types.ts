
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "conduct_acceptances": {
                  Row: {
                    "accepted_at": string,"id": string,"member_id": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"id"?: string,"member_id": string,"version": string
                  }
                  Update: {
                    "accepted_at"?: string,"id"?: string,"member_id"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conduct_acceptances_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"declared_links": {
                  Row: {
                    "declared_at": string,"ended_at": string | null,"id": string,"kind": string,"member_id": string,"other_member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "declared_at"?: string,"ended_at"?: string | null,"id"?: string,"kind": string,"member_id": string,"other_member_id": string
                  }
                  Update: {
                    "declared_at"?: string,"ended_at"?: string | null,"id"?: string,"kind"?: string,"member_id"?: string,"other_member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "declared_links_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "declared_links_other_member_id_fkey"
      columns: ["other_member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"evidence": {
                  Row: {
                    "assigned_at": string | null,"created_at": string,"ever_submitted": boolean,"goal_id": string,"id": string,"links": (string)[],"member_id": string,"revision_of": string | null,"skill": string,"status": string,"submitted_at": string | null,"summary": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string | null,"created_at"?: string,"ever_submitted"?: boolean,"goal_id": string,"id"?: string,"links"?: (string)[],"member_id": string,"revision_of"?: string | null,"skill": string,"status"?: string,"submitted_at"?: string | null,"summary"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_at"?: string | null,"created_at"?: string,"ever_submitted"?: boolean,"goal_id"?: string,"id"?: string,"links"?: (string)[],"member_id"?: string,"revision_of"?: string | null,"skill"?: string,"status"?: string,"submitted_at"?: string | null,"summary"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "evidence_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "learning_goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_revision_of_fkey"
      columns: ["revision_of"]
isOneToOne: false
      referencedRelation: "evidence"
      referencedColumns: ["id"]
    }
                  ]
                },"learning_goals": {
                  Row: {
                    "closed_at": string | null,"created_at": string,"focus_skill": string,"id": string,"member_id": string,"status": string,"title": string,"why": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"created_at"?: string,"focus_skill": string,"id"?: string,"member_id": string,"status"?: string,"title": string,"why"?: string | null
                  }
                  Update: {
                    "closed_at"?: string | null,"created_at"?: string,"focus_skill"?: string,"id"?: string,"member_id"?: string,"status"?: string,"title"?: string,"why"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_goals_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"member_skills": {
                  Row: {
                    "can_contribute": boolean,"links": (string)[],"member_id": string,"self_level": string | null,"skill": string,"updated_at": string,"wants_to_learn": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "can_contribute"?: boolean,"links"?: (string)[],"member_id": string,"self_level"?: string | null,"skill": string,"updated_at"?: string,"wants_to_learn"?: boolean
                  }
                  Update: {
                    "can_contribute"?: boolean,"links"?: (string)[],"member_id"?: string,"self_level"?: string | null,"skill"?: string,"updated_at"?: string,"wants_to_learn"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_skills_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"members": {
                  Row: {
                    "account_category": string | null,"closing_at": string | null,"created_at": string,"full_name": string | null,"id": string,"locale": string | null,"onboarding_completed_at": string | null,"time_zone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_category"?: string | null,"closing_at"?: string | null,"created_at"?: string,"full_name"?: string | null,"id": string,"locale"?: string | null,"onboarding_completed_at"?: string | null,"time_zone"?: string | null
                  }
                  Update: {
                    "account_category"?: string | null,"closing_at"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"locale"?: string | null,"onboarding_completed_at"?: string | null,"time_zone"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"onboarding_answers": {
                  Row: {
                    "city": string | null,"country": string | null,"experience": string | null,"free_times": (string)[],"hours": string | null,"intents": (string)[],"interests": (string)[],"intro": string | null,"last_saved_step": number,"learning": (string)[],"member_id": string,"skills": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"country"?: string | null,"experience"?: string | null,"free_times"?: (string)[],"hours"?: string | null,"intents"?: (string)[],"interests"?: (string)[],"intro"?: string | null,"last_saved_step": number,"learning"?: (string)[],"member_id": string,"skills"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "city"?: string | null,"country"?: string | null,"experience"?: string | null,"free_times"?: (string)[],"hours"?: string | null,"intents"?: (string)[],"interests"?: (string)[],"intro"?: string | null,"last_saved_step"?: number,"learning"?: (string)[],"member_id"?: string,"skills"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "onboarding_answers_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"organisation_registrations": {
                  Row: {
                    "category": string,"contact_position": string,"description": string,"id": string,"member_id": string,"name": string,"official_email": string,"status": string,"submitted_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"contact_position": string,"description": string,"id"?: string,"member_id": string,"name": string,"official_email": string,"status"?: string,"submitted_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "category"?: string,"contact_position"?: string,"description"?: string,"id"?: string,"member_id"?: string,"name"?: string,"official_email"?: string,"status"?: string,"submitted_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_registrations_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"policy_acceptances": {
                  Row: {
                    "content_sha256": string,"declaration": string,"id": string,"kind": string,"member_id": string,"policy_id": string,"recorded_at": string,"source": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_sha256": string,"declaration": string,"id"?: string,"kind": string,"member_id": string,"policy_id": string,"recorded_at"?: string,"source": string,"version": string
                  }
                  Update: {
                    "content_sha256"?: string,"declaration"?: string,"id"?: string,"kind"?: string,"member_id"?: string,"policy_id"?: string,"recorded_at"?: string,"source"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "policy_acceptances_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_visibility": {
                  Row: {
                    "audience": string,"field": string,"member_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience": string,"field": string,"member_id": string,"updated_at"?: string
                  }
                  Update: {
                    "audience"?: string,"field"?: string,"member_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_visibility_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"links": (string)[],"member_id": string,"summary": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"links"?: (string)[],"member_id": string,"summary"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"links"?: (string)[],"member_id"?: string,"summary"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"role_assignments": {
                  Row: {
                    "granted_at": string,"granted_by": string | null,"id": string,"member_id": string,"revoked_at": string | null,"revoked_by": string | null,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"granted_by"?: string | null,"id"?: string,"member_id": string,"revoked_at"?: string | null,"revoked_by"?: string | null,"role": string
                  }
                  Update: {
                    "granted_at"?: string,"granted_by"?: string | null,"id"?: string,"member_id"?: string,"revoked_at"?: string | null,"revoked_by"?: string | null,"role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_assignments_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_assignments_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_assignments_revoked_by_fkey"
      columns: ["revoked_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "access_log_entries": {
                  Row: {
                    "action": string,"actor": string | null,"corrects_event_id": string | null,"details": Json | null,"id": string,"occurred_at": string,"reason": string | null,"target_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "action"?: string | null,"actor"?: never,"corrects_event_id"?: string | null,"details"?: never,"id"?: string | null,"occurred_at"?: string | null,"reason"?: string | null,"target_type"?: string | null
                         }
                        Update: {
                           "action"?: string | null,"actor"?: never,"corrects_event_id"?: string | null,"details"?: never,"id"?: string | null,"occurred_at"?: string | null,"reason"?: string | null,"target_type"?: string | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "add_correction":
{ Args: { "p_assignment": string,"p_body": string }; Returns: undefined
                           },
"add_meeting_task":
{ Args: { "p_assignee": string,"p_due": string,"p_meeting": string,"p_title": string }; Returns: string
                           },
"add_report_note":
{ Args: { "p_note": string,"p_report": string }; Returns: undefined
                           },
"add_task":
{ Args: { "p_assignee": string,"p_description": string,"p_due": string,"p_pod": string,"p_title": string }; Returns: string
                           },
"add_venture_note":
{ Args: { "p_application": string,"p_note": string }; Returns: undefined
                           },
"archive_task":
{ Args: { "p_task": string }; Returns: undefined
                           },
"ask_for_more_information":
{ Args: { "p_assignment": string,"p_question": string }; Returns: undefined
                           },
"assign_appeal":
{ Args: { "p_appeal": string,"p_decider": string }; Returns: undefined
                           },
"assign_report":
{ Args: { "p_report": string,"p_reviewer": string }; Returns: undefined
                           },
"assign_review":
{ Args: { "p_confirm_repeat"?: boolean,"p_evidence": string,"p_reviewer": string }; Returns: string
                           },
"assign_task_to_me":
{ Args: { "p_task": string }; Returns: undefined
                           },
"begin_voice_note":
{ Args: { "p_conversation": string }; Returns: string
                           },
"block_member":
{ Args: { "p_member": string }; Returns: undefined
                           },
"cancel_account_closure":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"carry_out_closure":
{ Args: { "p_note"?: string,"p_request": string }; Returns: Json
                           },
"close_goal":
{ Args: { "p_goal": string,"p_outcome": string }; Returns: undefined
                           },
"close_pod":
{ Args: { "p_pod": string }; Returns: undefined
                           },
"close_report":
{ Args: { "p_note": string,"p_outcome": string,"p_report": string }; Returns: undefined
                           },
"complete_onboarding":
{ Args: { "p_conduct_version": string,"p_time_zone"?: string }; Returns: string
                           },
"complete_registration":
{ Args: { "p_age_18_plus": boolean,"p_age_version": string,"p_category": string,"p_full_name": string,"p_organisation"?: Json,"p_privacy_acknowledged": boolean,"p_privacy_version": string,"p_terms_agreed": boolean,"p_terms_version": string }; Returns: string
                           },
"create_goal":
{ Args: { "p_focus_skill": string,"p_title": string,"p_why"?: string }; Returns: string
                           },
"create_pod":
{ Args: { "p_focus_skills": (string)[],"p_label"?: string,"p_name": string,"p_purpose": string,"p_rhythm": string,"p_seats": number,"p_weekly_time": string }; Returns: string
                           },
"decide_appeal":
{ Args: { "p_appeal": string,"p_outcome": string,"p_reasoning": string }; Returns: undefined
                           },
"decide_request":
{ Args: { "p_accept": boolean,"p_reason"?: string,"p_request": string }; Returns: undefined
                           },
"decide_venture":
{ Args: { "p_application": string,"p_feedback": string,"p_outcome": string }; Returns: undefined
                           },
"declare_conflict":
{ Args: { "p_assignment": string }; Returns: undefined
                           },
"decline_review":
{ Args: { "p_assignment": string }; Returns: undefined
                           },
"delete_departed_conversation":
{ Args: { "p_conversation": string }; Returns: undefined
                           },
"delete_evidence_draft":
{ Args: { "p_evidence": string }; Returns: undefined
                           },
"delete_task":
{ Args: { "p_task": string }; Returns: undefined
                           },
"end_meeting":
{ Args: { "p_meeting": string }; Returns: undefined
                           },
"file_appeal":
{ Args: { "p_assignment": string,"p_reason": string }; Returns: string
                           },
"find_member_for_grant":
{ Args: { "p_email": string }; Returns: Json
                           },
"get_appeal_case":
{ Args: { "p_appeal": string }; Returns: Json
                           },
"get_appeal_queue":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_assigned_report":
{ Args: { "p_report": string }; Returns: Json
                           },
"get_assignment_queue":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_call_updates":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_check_ins":
{ Args: { "p_before": string,"p_pod": string }; Returns: Json
                           },
"get_closure_queue":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_conversation":
{ Args: { "p_before"?: number,"p_conversation": string }; Returns: Json
                           },
"get_conversation_calls":
{ Args: { "p_conversation": string }; Returns: Json
                           },
"get_evidence_reviews":
{ Args: { "p_evidence": string }; Returns: Json
                           },
"get_inbox":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_member_profile":
{ Args: { "p_member": string,"p_preview_as"?: string }; Returns: Json
                           },
"get_messageable_members":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_missed_calls":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_appeal_cases":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_assignments":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_blocks":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_closure":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_lead_proposals":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_levels":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_matching_consent":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_notices":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_pod_notices":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_pod_suggestions":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_pods":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_policy_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_reports":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_safety_cases":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_skill_history":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_suggestion_snapshots":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_ventures":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_pod":
{ Args: { "p_pod": string }; Returns: Json
                           },
"get_pod_meetings":
{ Args: { "p_pod": string }; Returns: Json
                           },
"get_pod_skill_coverage":
{ Args: { "p_pod": string }; Returns: Json
                           },
"get_pod_suggested_requests":
{ Args: { "p_pod": string }; Returns: Json
                           },
"get_report_queue":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_review_case":
{ Args: { "p_assignment": string }; Returns: Json
                           },
"get_reviewer_options":
{ Args: { "p_evidence": string }; Returns: Json
                           },
"get_role_holders":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_room_cleanup":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_safety_reviewers":
{ Args: { "p_report": string }; Returns: Json
                           },
"get_venture_application":
{ Args: { "p_application": string }; Returns: Json
                           },
"get_venture_queue":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_workspace":
{ Args: { "p_archived"?: boolean,"p_pod": string }; Returns: Json
                           },
"grant_role":
{ Args: { "p_member": string,"p_reason": string,"p_role": string }; Returns: string
                           },
"hide_pod_suggestion":
{ Args: { "p_pod": string,"p_reason"?: string }; Returns: undefined
                           },
"join_meeting":
{ Args: { "p_meeting": string }; Returns: Json
                           },
"leave_meeting":
{ Args: { "p_meeting": string }; Returns: undefined
                           },
"leave_pod":
{ Args: { "p_pod": string }; Returns: undefined
                           },
"list_founderless_pods":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"list_open_pods":
{ Args: { "p_open_only"?: boolean,"p_skill"?: string,"p_weekly_time"?: string }; Returns: Json
                           },
"mark_read":
{ Args: { "p_conversation": string,"p_seq": number }; Returns: undefined
                           },
"meeting_beat":
{ Args: { "p_meeting": string }; Returns: Json
                           },
"move_task":
{ Args: { "p_status": string,"p_task": string }; Returns: undefined
                           },
"propose_interim_lead":
{ Args: { "p_member": string,"p_note"?: string,"p_pod": string }; Returns: string
                           },
"record_policy_declarations":
{ Args: { "p_age_18_plus": boolean,"p_age_version": string,"p_privacy_acknowledged": boolean,"p_privacy_version": string,"p_terms_agreed": boolean,"p_terms_version": string }; Returns: undefined
                           },
"reply_to_reviewer":
{ Args: { "p_assignment": string,"p_reply": string }; Returns: undefined
                           },
"report_message":
{ Args: { "p_category": string,"p_message": string,"p_note": string }; Returns: string
                           },
"request_account_closure":
{ Args: { "p_removal_note"?: string }; Returns: string
                           },
"request_interim_lead":
{ Args: { "p_pod": string }; Returns: undefined
                           },
"request_to_join":
{ Args: { "p_label": string,"p_note": string,"p_pod": string }; Returns: string
                           },
"request_to_join_from_suggestion":
{ Args: { "p_label": string,"p_note": string,"p_pod": string }; Returns: string
                           },
"respond_to_lead_proposal":
{ Args: { "p_accept": boolean,"p_proposal": string }; Returns: undefined
                           },
"respond_to_meeting":
{ Args: { "p_accept": boolean,"p_meeting": string }; Returns: undefined
                           },
"resubmit_venture":
{ Args: { "p_application": string,"p_proposal": Json }; Returns: undefined
                           },
"revoke_role":
{ Args: { "p_assignment": string,"p_reason": string }; Returns: undefined
                           },
"save_check_in":
{ Args: { "p_blocked": string,"p_moved": string,"p_next": string,"p_pod": string }; Returns: string
                           },
"save_evidence":
{ Args: { "p_evidence": string,"p_fields": Json }; Returns: string
                           },
"save_my_skills":
{ Args: { "p_skills": Json }; Returns: number
                           },
"save_onboarding_step":
{ Args: { "p_answers": Json,"p_step": number }; Returns: undefined
                           },
"save_overview":
{ Args: { "p_focus": string,"p_how_we_work": string,"p_pod": string,"p_problem": string,"p_success": string }; Returns: undefined
                           },
"schedule_pod_meeting":
{ Args: { "p_at": string,"p_description": string,"p_invite"?: (string)[],"p_media": string,"p_minutes": number,"p_pod": string,"p_title": string }; Returns: string
                           },
"send_message":
{ Args: { "p_body": string,"p_conversation": string }; Returns: number
                           },
"send_review":
{ Args: { "p_assignment": string,"p_decision": string,"p_feedback": string,"p_ratings": (string)[] }; Returns: undefined
                           },
"send_voice_note":
{ Args: { "p_duration_ms": number,"p_note": string,"p_waveform": (number)[] }; Returns: number
                           },
"set_matching_consent":
{ Args: { "p_on": boolean }; Returns: Json
                           },
"set_pod_interests":
{ Args: { "p_interests": (string)[],"p_pod": string }; Returns: undefined
                           },
"set_pod_suggestions":
{ Args: { "p_open": boolean,"p_pod": string }; Returns: undefined
                           },
"set_profile_visibility":
{ Args: { "p_audience": string,"p_field": string }; Returns: undefined
                           },
"start_direct":
{ Args: { "p_member": string }; Returns: string
                           },
"start_direct_call":
{ Args: { "p_conversation": string,"p_media": string }; Returns: string
                           },
"start_pod_meeting":
{ Args: { "p_invite"?: (string)[],"p_media": string,"p_pod": string,"p_title"?: string }; Returns: string
                           },
"start_revision":
{ Args: { "p_evidence": string }; Returns: string
                           },
"start_venture_review":
{ Args: { "p_application": string }; Returns: undefined
                           },
"step_down_as_lead":
{ Args: { "p_pod": string }; Returns: undefined
                           },
"submit_evidence":
{ Args: { "p_evidence": string }; Returns: undefined
                           },
"submit_venture":
{ Args: { "p_proposal": Json }; Returns: string
                           },
"take_voice_erasures":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"unblock_member":
{ Args: { "p_member": string }; Returns: undefined
                           },
"update_profile":
{ Args: { "p_changes": Json }; Returns: (string)[]
                           },
"update_task":
{ Args: { "p_assignee": string,"p_description": string,"p_due": string,"p_task": string,"p_title": string }; Returns: undefined
                           },
"withdraw_evidence":
{ Args: { "p_evidence": string }; Returns: undefined
                           },
"withdraw_request":
{ Args: { "p_request": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
