#!/usr/bin/env node
const fs   = require('fs');
const path = require('path');
const target = path.resolve(__dirname, '../src/environments/environment.prod.ts');
const content = `export const environment = {
  production: true,
  supabaseUrl:  '${process.env.SUPABASE_URL || ''}',
  supabaseKey:  '${process.env.SUPABASE_ANON_KEY || ''}',
};
`;
fs.writeFileSync(target, content);
console.log('✓ environment.prod.ts written');
