-- School Hub 2.1: recurring personal calendar events.
alter table public.user_calendar_events
  add column if not exists recurrence text not null default 'none';
alter table public.user_calendar_events
  drop constraint if exists user_calendar_events_recurrence_check;
alter table public.user_calendar_events
  add constraint user_calendar_events_recurrence_check
  check (recurrence in ('none','daily','weekly','monthly'));
create index if not exists user_calendar_events_recurrence_date_idx
  on public.user_calendar_events(recurrence,event_date)
  where recurrence <> 'none';
