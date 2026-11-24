create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create type public.app_role as enum (
  'admin',
  'rh',
  'supervisor',
  'employee'
);

create type public.attendance_kind as enum ('in', 'out');
create type public.attendance_result as enum ('accepted', 'rejected');
create type public.schedule_exception_kind as enum ('day_off', 'override');
create type public.absence_status as enum (
  'pending_review',
  'confirmed_absence',
  'justified',
  'cancelled'
);
create type public.supervisor_review_status as enum (
  'pending',
  'confirmed',
  'needs_correction'
);
create type public.adjustment_status as enum ('pending', 'approved', 'rejected');
create type public.adjustment_kind as enum (
  'add_event',
  'replace_event',
  'void_event',
  'justify_absence'
);
