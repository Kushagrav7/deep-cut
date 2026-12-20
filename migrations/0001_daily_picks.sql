create table if not exists daily_picks (
  day text not null,
  prompt text not null,
  track_id text not null,
  title text not null,
  artist text not null,
  art text not null default '',
  picks integer not null default 1,
  primary key (day, prompt, track_id)
);
