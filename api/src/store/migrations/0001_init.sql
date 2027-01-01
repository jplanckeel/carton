CREATE TABLE users (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email      text NOT NULL UNIQUE,
    name       text NOT NULL DEFAULT '',
    color      text NOT NULL DEFAULT '#FFC93C',
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Connexion sans mot de passe : un code à six chiffres envoyé par email.
CREATE TABLE login_codes (
    email      text PRIMARY KEY,
    code_hash  bytea NOT NULL,
    attempts   int NOT NULL DEFAULT 0,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
    token_hash bytea PRIMARY KEY,
    user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

-- created_by NULL : fiche du catalogue commun (BoardGameGeek ou données de démo).
CREATE TABLE games (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bgg_id       int UNIQUE,
    barcode      text NOT NULL DEFAULT '',
    name         text NOT NULL,
    pitch        text NOT NULL DEFAULT '',
    kind         text NOT NULL,
    weight       text NOT NULL,
    min_players  int NOT NULL CHECK (min_players >= 1),
    max_players  int NOT NULL CHECK (max_players >= min_players),
    best_players int[] NOT NULL DEFAULT '{}',
    duration_min int NOT NULL CHECK (duration_min > 0),
    learn_min    int NOT NULL DEFAULT 0,
    min_age      int NOT NULL DEFAULT 0,
    steps        text[] NOT NULL DEFAULT '{}',
    contents     text[] NOT NULL DEFAULT '{}',
    image_url    text NOT NULL DEFAULT '',
    bg           text NOT NULL DEFAULT '#35246B',
    fg           text NOT NULL DEFAULT '#FFFFFF',
    spine        text NOT NULL DEFAULT '#FFC93C',
    spine_fg     text NOT NULL DEFAULT '#1C1433',
    created_by   uuid REFERENCES users ON DELETE SET NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX games_barcode ON games (barcode) WHERE barcode <> '';
CREATE INDEX games_name ON games (lower(name));

CREATE TABLE collection (
    user_id  uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    game_id  uuid NOT NULL REFERENCES games ON DELETE CASCADE,
    added_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, game_id)
);

CREATE TABLE groups (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name       text NOT NULL,
    slug       text NOT NULL UNIQUE,
    owner_id   uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE group_members (
    group_id  uuid NOT NULL REFERENCES groups ON DELETE CASCADE,
    user_id   uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    joined_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, user_id)
);
CREATE INDEX group_members_user ON group_members (user_id);

CREATE TABLE events (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug             text NOT NULL UNIQUE,
    group_id         uuid REFERENCES groups ON DELETE SET NULL,
    host_id          uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    title            text NOT NULL DEFAULT '',
    place            text NOT NULL DEFAULT '',
    address          text NOT NULL DEFAULT '',
    starts_at        timestamptz NOT NULL,
    ends_at          timestamptz NOT NULL CHECK (ends_at > starts_at),
    tz               text NOT NULL DEFAULT 'Europe/Paris',
    expected_players int NOT NULL CHECK (expected_players BETWEEN 2 AND 20),
    max_game_min     int NOT NULL DEFAULT 60,
    kinds            text[] NOT NULL DEFAULT '{}',
    plan_game_ids    uuid[],
    cancelled        boolean NOT NULL DEFAULT false,
    sequence         int NOT NULL DEFAULT 0,
    created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_host ON events (host_id);

-- user_id : personne avec un compte. guest_hash : invité reconnu par un cookie.
CREATE TABLE participants (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id   uuid NOT NULL REFERENCES events ON DELETE CASCADE,
    user_id    uuid REFERENCES users ON DELETE CASCADE,
    guest_hash bytea,
    name       text NOT NULL,
    color      text NOT NULL,
    answer     text NOT NULL DEFAULT 'pending' CHECK (answer IN ('pending', 'yes', 'maybe', 'no')),
    moods      text[] NOT NULL DEFAULT '{}',
    voted_at   timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (event_id, user_id),
    UNIQUE (event_id, guest_hash)
);
CREATE INDEX participants_user ON participants (user_id);
CREATE INDEX participants_guest ON participants (guest_hash);

CREATE TABLE votes (
    participant_id uuid NOT NULL REFERENCES participants ON DELETE CASCADE,
    game_id        uuid NOT NULL REFERENCES games ON DELETE CASCADE,
    value          smallint NOT NULL CHECK (value BETWEEN 0 AND 2),
    PRIMARY KEY (participant_id, game_id)
);

CREATE TABLE plays (
    event_id    uuid NOT NULL REFERENCES events ON DELETE CASCADE,
    game_id     uuid NOT NULL REFERENCES games ON DELETE CASCADE,
    winner_id   uuid REFERENCES participants ON DELETE SET NULL,
    finished_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (event_id, game_id)
);
