interface Endpoints {
  health: string;
  tenantHealth: string;
  me: string;
  register: string;
  login: string;
  usage: string | null;
  billing: { 
    invoices: string | null;
    pay: ((invoiceId: string) => string) | null ;
  };
  ledger: {
    list: string;
    detail: ((transactionId: string) => string) | null;
    create: string;
  };
}

export const endpoints: Endpoints = {
  health: '/health',
  tenantHealth: '/tenant/health',
  me: '/auth/me',
  register: '/auth/register',
  login: '/auth/login',
  usage: '/analytics/usage',
  billing: { invoices: null, pay: null }, // backend ke billing.routes.ts se confirm karke bharna
  ledger: {
    list: '/ledger',
    detail: null, // detail API abhi backend mein nahi hai
    create: '/ledger',
  },
};

export function requireEndpoint(path: string | null, name: string): string {
  if (!path) throw new Error(`The ${name} API is not available on the backend yet.`);
  return path;
}