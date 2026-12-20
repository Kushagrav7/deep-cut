create table if not exists prompt_suggestions (
  text text primary key,
  created_at text not null
);

create unique index if not exists prompt_suggestions_lower on prompt_suggestions (lower(text));

create table if not exists prompt_days (
  day text primary key,
  prompts text not null
);
