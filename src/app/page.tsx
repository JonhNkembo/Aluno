import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import AuthScreen from '@/components/AuthScreen';

export default async function HomePage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
    if (profile) redirect(profile.role === 'teacher' ? '/professor' : '/aluno');
  }

  return <AuthScreen />;
}
