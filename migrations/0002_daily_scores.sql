create table if not exists daily_scores (
  day text not null,
  player text not null,
  score integer not null,
  primary key (day, player)
);
