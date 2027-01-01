-- De quoi choisir pendant le vote : ce qu'on fait dans le jeu, et ce qu'en pense BoardGameGeek.
-- bgg_voters NULL : la note n'a jamais été demandée. 0 : personne n'a encore noté le jeu.
ALTER TABLE games
    ADD COLUMN tags        text[] NOT NULL DEFAULT '{}',
    ADD COLUMN bgg_average real,
    ADD COLUMN bgg_voters  int;
