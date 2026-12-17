-- Harden profile creation on new auth user:
-- - normalize email to lowercase to match app-level email normalization
-- - ignore duplicate inserts for an existing profile id instead of failing signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, onboarding_completed, is_admin)
  VALUES (
    new.id,
    lower(NEW.email),
    COALESCE(new.raw_user_meta_data->>'full_name', ''),
    false,
    false
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
