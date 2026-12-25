import next from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';
const config = [...next, ...ts, { ignores: ['public/pdfjs/**'] }];
export default config;
