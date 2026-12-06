-- Workout types: add bike and hybrid; fold kettlebells into weights.
-- Existing kettlebell workouts keep their kb_snapshot (circuit) and are relabeled weights.
update meanjoe.workouts set type = 'weights' where type = 'kettlebells';

alter table meanjoe.workouts drop constraint workouts_type_check;
alter table meanjoe.workouts add constraint workouts_type_check
  check (type in ('walk','run','bike','weights','hybrid'));
