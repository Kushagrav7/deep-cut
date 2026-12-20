create table if not exists submit_guard (
  day text not null,
  key text not null,
  n integer not null,
  primary key (day, key)
);
