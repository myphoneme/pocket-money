export interface User {
  id: string;
  google_id: string;
  email: string;
  name: string;
  picture?: string;
  has_email_setup: boolean;
}

export interface AuthResponse {
  token: string;
  user: User;
}
