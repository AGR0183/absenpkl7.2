-- Set PIN for admin account named Agus Rusbandi without changing other accounts.

WITH target_admins AS (
  SELECT ur.user_id
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.role = 'admin'
    AND btrim(p.nama_siswa) = 'Agus Rusbandi'
)
UPDATE public.profiles p
SET pin = '113344',
    updated_at = now()
FROM target_admins ta
WHERE p.id = ta.user_id;

DELETE FROM public.pin_lockout pl
USING public.user_roles ur
JOIN public.profiles p ON p.id = ur.user_id
WHERE ur.role = 'admin'
  AND btrim(p.nama_siswa) = 'Agus Rusbandi'
  AND pl.user_id = ur.user_id;
