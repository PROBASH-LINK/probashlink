import 'server-only';

export function officialMetaMockToken(){
  const token=process.env.OFFICIAL_META_MOCK_PROXY_TOKEN;
  return process.env.NODE_ENV==='development'&&process.env.OFFICIAL_META_INBOX_ENABLED==='true'&&
    token&&token.length>=24 ? token : undefined;
}
