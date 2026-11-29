DO $migration$
DECLARE definition text;
BEGIN
  SELECT pg_get_functiondef('public.spire_clear_in(uuid,integer,text)'::regprocedure) INTO definition;
  IF position('greatest(1,h.level+_floor/20)' IN definition) = 0 THEN
    RAISE EXCEPTION 'Spire drop formula changed; refusing to alter unrelated reward logic';
  END IF;
  EXECUTE replace(definition, 'greatest(1,h.level+_floor/20)', 'least(greatest(0,h.level)+5,greatest(1,h.level+_floor/20))');
END
$migration$;