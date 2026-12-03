-- Enforce competition boundaries at the database level.
-- A vote can only reference a participant registered in the same competition.
-- A lucky-draw winner can only reference a draw from the same competition.

alter table public.participants
  add constraint participants_id_competition_unique unique (id, competition_id);

alter table public.votes
  add constraint votes_participant_competition_fkey
  foreign key (participant_id, competition_id)
  references public.participants (id, competition_id)
  on delete cascade;

alter table public.lucky_draws
  add constraint lucky_draws_id_competition_unique unique (id, competition_id);

alter table public.lucky_draw_winners
  add constraint lucky_draw_winners_draw_competition_fkey
  foreign key (draw_id, competition_id)
  references public.lucky_draws (id, competition_id)
  on delete cascade;
