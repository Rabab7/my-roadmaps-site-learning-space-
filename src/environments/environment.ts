export interface AppEnvironment {
  production: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export const environment: AppEnvironment = {
  production: false,
  supabaseUrl: '',
  supabaseAnonKey: '',
};
