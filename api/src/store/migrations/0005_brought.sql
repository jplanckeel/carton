-- Les jeux qu'un invité sans compte apporte à une soirée.
CREATE TABLE brought (
    participant_id uuid NOT NULL REFERENCES participants ON DELETE CASCADE,
    game_id        uuid NOT NULL REFERENCES games ON DELETE CASCADE,
    added_at       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (participant_id, game_id)
);

-- Une fiche écrite par un invité ne sert qu'à sa soirée, et disparaît avec elle.
-- NULL : fiche d'un compte ou du catalogue commun.
ALTER TABLE games ADD COLUMN created_in uuid REFERENCES events ON DELETE CASCADE;
CREATE INDEX games_created_in ON games (created_in) WHERE created_in IS NOT NULL;
