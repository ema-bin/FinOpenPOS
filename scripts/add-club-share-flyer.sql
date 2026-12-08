-- Fondo y contacto del flier de turnos libres. Correr en el SQL editor.
-- Se puede correr más de una vez. No borra datos.

ALTER TABLE clubs ADD COLUMN IF NOT EXISTS share_background_url TEXT;
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS reservation_contact TEXT;
