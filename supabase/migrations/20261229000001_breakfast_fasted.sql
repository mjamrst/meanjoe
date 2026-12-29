-- Intermittent fasting: "I fasted through breakfast". Counts as breakfast in the Diet
-- rule. Additive; existing days stay false.
alter table meanjoe.days add column breakfast_fasted boolean not null default false;
