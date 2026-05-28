-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public.nights (
  night_id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  user_id uuid NOT NULL,
  Go_to_sleep timestamp with time zone NOT NULL,
  Max_wake_up timestamp with time zone NOT NULL,
  Awakening_window bigint NOT NULL,
  sleep_efficiency integer,
  deep_sleep integer,
  rem_sleep integer,
  light_sleep integer,
  Actual_wake_up timestamp with time zone,
  sleep_onset integer CHECK (sleep_onset > 0),
  rem_latency integer CHECK (rem_latency > 0),
  awakenings integer,
  total_duration integer CHECK (total_duration > 0),
  date date,
  CONSTRAINT nights_pkey PRIMARY KEY (night_id),
  CONSTRAINT Nights_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TABLE public.sleep_data (
  night_id bigint NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  sleep_stage smallint NOT NULL,
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  user_id uuid NOT NULL,
  CONSTRAINT sleep_data_pkey PRIMARY KEY (id),
  CONSTRAINT sleep_data_night_id_fkey FOREIGN KEY (night_id) REFERENCES public.nights(night_id),
  CONSTRAINT sleep_data_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TABLE public.user_info (
  Index bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  user_name text NOT NULL UNIQUE,
  age integer,
  height integer,
  weight real,
  exercise_index real,
  user_id uuid NOT NULL,
  date_of_birth date,
  CONSTRAINT user_info_pkey PRIMARY KEY (user_id),
  CONSTRAINT Users_information_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);