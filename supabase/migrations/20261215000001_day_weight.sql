-- Daily weigh-in (pounds), logged on the Progress photo card. Optional.
alter table meanjoe.days add column weight_lb numeric(5,1)
  check (weight_lb between 50 and 800);
