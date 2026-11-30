export interface AppEnvironment {
  production: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export const environment: AppEnvironment = {
  production: false,
  supabaseUrl: 'https://swaymeezwixpdcaknirl.supabase.co',
  supabaseAnonKey: 'sb_publishable_KQyOLontQs2BbqUGyKxG6w_st6wvkKX',
};
