-- Les dates proposées pour une soirée. Une fois la date choisie, elles restent
-- en base : rouvrir le vote redonne les réponses déjà reçues.
ALTER TABLE events ADD COLUMN picking_date boolean NOT NULL DEFAULT false;

CREATE TABLE event_dates (
    id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id  uuid NOT NULL REFERENCES events ON DELETE CASCADE,
    starts_at timestamptz NOT NULL,
    ends_at   timestamptz NOT NULL CHECK (ends_at > starts_at),
    UNIQUE (event_id, starts_at)
);

-- 0 : non, 1 : peut-être, 2 : oui.
CREATE TABLE date_votes (
    participant_id uuid NOT NULL REFERENCES participants ON DELETE CASCADE,
    date_id        uuid NOT NULL REFERENCES event_dates ON DELETE CASCADE,
    value          smallint NOT NULL CHECK (value BETWEEN 0 AND 2),
    PRIMARY KEY (participant_id, date_id)
);
CREATE INDEX date_votes_date ON date_votes (date_id);
