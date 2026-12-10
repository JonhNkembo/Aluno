import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import StudentDashboard from '@/components/StudentDashboard';
import type { Profile } from '@/lib/types';

export default async function AlunoPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/');

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, name, email, matricula')
    .eq('id', user.id)
    .single();

  if (!profile) redirect('/');
  if (profile.role !== 'student') redirect('/professor');

  return <StudentDashboard profile={profile as Profile} />;
}
