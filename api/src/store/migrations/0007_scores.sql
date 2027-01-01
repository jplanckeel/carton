-- Les points notés pendant une partie. line : une ligne de la fiche de score, ou le numéro de la manche.
CREATE TABLE scores (
    event_id       uuid NOT NULL REFERENCES events ON DELETE CASCADE,
    game_id        uuid NOT NULL REFERENCES games ON DELETE CASCADE,
    line           text NOT NULL,
    participant_id uuid NOT NULL REFERENCES participants ON DELETE CASCADE,
    points         int NOT NULL,
    PRIMARY KEY (event_id, game_id, line, participant_id)
);
