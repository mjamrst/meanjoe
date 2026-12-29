-- Loads four kettlebell routines into ONE account. Not a migration: it never runs on its own.
-- Replace __LOGIN_EMAIL__ with the person's login email when running it (don't save it here).
-- Safe to run twice: ids are derived from the user, and existing routines are left alone,
-- so it never duplicates a routine or overwrites later edits.
do $$
declare
  uid uuid;
  warmup constant text := 'Warm-up 3 min: 5 halos each way, 10 hip hinges, 5 slow goblet squats, 10 easy swings. Follow with a 15 min Peloton ride.';
begin
  select m.user_id into uid from meanjoe.members m join auth.users u on u.id = m.user_id
    where lower(u.email) = lower('__LOGIN_EMAIL__');
  if uid is null then raise exception 'No Mean Joe member with that login email'; end if;

  insert into meanjoe.routines (id, user_id, name, note, kind, rounds, rest, weekday, position, exercises) values
  (md5(uid::text || ':push-day')::uuid, uid, 'Push Day', warmup || ' Finish every set of a move before the next.', 'straight', 3, '45–75 sec', 1, 1, '[
    {"id":"1","name":"Single-arm overhead press","sets":4,"count_as":"sets","target":"6–8 per side","weight":"35 lb","cue":"Ribs down, glutes tight. Can''t get 6 clean? Finish the set with 25."},
    {"id":"2","name":"Double floor press","sets":3,"count_as":"sets","target":"10–12","weight":"two 35s","cue":"Elbows at 45°, pause when they touch down."},
    {"id":"3","name":"Tempo push-ups","sets":3,"count_as":"sets","target":"8–12 with 3 seconds down","weight":"bodyweight","cue":"Straight line, head to heels."},
    {"id":"4","name":"Overhead triceps extension","sets":2,"count_as":"sets","target":"12","weight":"20–25 lb","cue":"Both hands on one bell, elbows forward."},
    {"id":"5","name":"Core: dead bug","sets":3,"count_as":"rounds","target":"8 per side","weight":"","cue":"Lower back stays on the floor."},
    {"id":"6","name":"Core: front plank","sets":3,"count_as":"rounds","target":"30–45 seconds","weight":"","cue":"Straight after each dead bug set."}
  ]'::jsonb),
  (md5(uid::text || ':pull-day')::uuid, uid, 'Pull Day', warmup, 'straight', 3, '45–75 sec', 2, 2, '[
    {"id":"1","name":"Kettlebell swings","sets":6,"count_as":"sets","target":"10 reps, one set each minute","weight":"44 lb","cue":"Hinge, don''t squat. Snap the hips."},
    {"id":"2","name":"Single-arm row","sets":4,"count_as":"sets","target":"8–10 per arm","weight":"44 lb","cue":"Free hand on the bed or a chair, squeeze 1 second at the top."},
    {"id":"3","name":"Double Romanian deadlift","sets":3,"count_as":"sets","target":"10","weight":"two 35s","cue":"Flat back, bells close to the legs, slow on the way down."},
    {"id":"4","name":"Curls","sets":2,"count_as":"sets","target":"10–12","weight":"two 20s","cue":"Elbows pinned, no swinging."},
    {"id":"5","name":"Core: suitcase march","sets":3,"count_as":"rounds","target":"30 seconds per side","weight":"44 lb","cue":"Stay tall, don''t lean toward the bell."},
    {"id":"6","name":"Core: side plank","sets":3,"count_as":"rounds","target":"20–30 seconds per side","weight":"","cue":"Straight after each march."}
  ]'::jsonb),
  (md5(uid::text || ':legs-core')::uuid, uid, 'Legs + Core', warmup, 'straight', 3, '45–75 sec', 4, 3, '[
    {"id":"1","name":"Goblet squat, 3 seconds down","sets":4,"count_as":"sets","target":"8–10","weight":"35 lb","cue":"All four sets at 10? Move to 40."},
    {"id":"2","name":"Reverse lunge","sets":3,"count_as":"sets","target":"8 per side","weight":"bodyweight in week 5, then two 20s","cue":"Step back, not forward."},
    {"id":"3","name":"Glute bridge","sets":3,"count_as":"sets","target":"12–15","weight":"44 lb","cue":"Bell on hips, squeeze 2 seconds at the top."},
    {"id":"4","name":"Core: plank pull-through","sets":3,"count_as":"rounds","target":"6 per side","weight":"15–20 lb","cue":"Hips stay square."},
    {"id":"5","name":"Core: reverse crunch","sets":3,"count_as":"rounds","target":"10–12","weight":"","cue":"Lower slowly, no swinging."},
    {"id":"6","name":"Core: hollow hold","sets":3,"count_as":"rounds","target":"20–30 seconds","weight":"","cue":"Lower back pressed into the floor."}
  ]'::jsonb),
  (md5(uid::text || ':the-circuit')::uuid, uid, 'The Circuit', '5 rounds in weeks 7–8. ' || warmup, 'circuit', 4, '75–90 sec between rounds', 6, 4, '[
    {"id":"1","name":"Kettlebell swings","sets":4,"count_as":"rounds","target":"15 reps","weight":"44 lb","cue":""},
    {"id":"2","name":"Goblet squat","sets":4,"count_as":"rounds","target":"10 reps","weight":"35 lb","cue":""},
    {"id":"3","name":"Single-arm overhead press","sets":4,"count_as":"rounds","target":"8 per side","weight":"35 lb","cue":""},
    {"id":"4","name":"Single-arm row","sets":4,"count_as":"rounds","target":"10 per arm","weight":"40 lb","cue":""},
    {"id":"5","name":"Explosive push-ups","sets":4,"count_as":"rounds","target":"8–10 reps","weight":"bodyweight","cue":""},
    {"id":"6","name":"Front plank","sets":4,"count_as":"rounds","target":"30–45 seconds","weight":"","cue":""}
  ]'::jsonb)
  on conflict (id) do nothing;
end $$;
