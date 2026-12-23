-- Quick diet check-off: "I stuck to the plan today". Either this or three logged
-- meals (plus no alcohol) completes the Diet category. Additive; existing days stay false.
alter table meanjoe.days add column diet_followed boolean not null default false;
