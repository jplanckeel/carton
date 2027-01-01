-- Les lignes de la fiche de score, écrites par le propriétaire du jeu. NULL : il n'a rien écrit.
ALTER TABLE collection ADD COLUMN score_lines text[];
