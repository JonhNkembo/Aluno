import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import TeacherDashboard from '@/components/TeacherDashboard';
import type { Profile } from '@/lib/types';

export default async function ProfessorPage() {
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
  if (profile.role !== 'teacher') redirect('/aluno');

  return <TeacherDashboard profile={profile as Profile} />;
}
