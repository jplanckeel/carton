-- Chaque propriétaire peut raconter son jeu à ses amis. NULL : il n'a rien écrit.
ALTER TABLE collection
    ADD COLUMN pitch text,
    ADD COLUMN steps text[];

-- L'accroche des fiches importées était un extrait du texte de BoardGameGeek,
-- et leurs conditions interdisent de le couper.
UPDATE games SET pitch = '' WHERE bgg_id IS NOT NULL;
