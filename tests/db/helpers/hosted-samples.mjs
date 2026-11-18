// Builds hosted-looking sample strings for guard tests (V4, V5, V6) from fragments, so no forbidden
// string appears literally in the repository (handoff rev 3 §5.2). Never inline these strings in tests.
const S = ['supa', 'base'].join('');
const SU = S.toUpperCase();

/** Hosted-targeting CLI flags and sensitive variable names, built from fragments. */
export const flags = {
  remote: `-${'-'}${['rem', 'ote'].join('')}`,
  dbUrl: `-${'-'}${['db', '-url'].join('')}`,
  linked: `-${'-'}${['lin', 'ked'].join('')}`,
  projectRef: `-${'-'}${['project', '-ref'].join('')}`,
};
export const envNames = {
  accessToken: [SU, 'ACCESS', 'TOKEN'].join('_'),
};

export const samples = {
  hostedApiUrl: () => `https://abcdefghijklmnopqrst.${S}.${['c', 'o'].join('')}`,
  hostedDbUrl: (port = 5432) =>
    `postgresql://postgres:pw@db.abcdefghijklmnopqrst.${S}.${['c', 'o'].join('')}:${port}/postgres`,
  dashboardUrl: () =>
    `https://${S}.${['co', 'm'].join('')}/${['dash', 'board'].join('')}/project/x`,
  linkCommand: () => `npx ${S} ${['li', 'nk'].join('')} --project-ref x`,
  loginCommand: () => `${S} ${['log', 'in'].join('')}`,
  dbPushCommand: () => `npx ${S} ${['d', 'b'].join('')} ${['pu', 'sh'].join('')}`,
  linkedFlag: () => `npx ${S} gen types -${'-'}${['lin', 'ked'].join('')}`,
  dbUrlFlag: () => `npx ${S} gen types -${'-'}${['db', '-url'].join('')} x`,
  remoteFlag: () => `npx ${S} db reset -${'-'}${['rem', 'ote'].join('')}`,
  accessTokenVar: () => `${[SU, 'ACCESS', 'TOKEN'].join('_')}=x`,
  dbPasswordVar: () => `${[SU, 'DB', 'PASSWORD'].join('_')}=x`,
  projectRefFlag: () => `${['--project', '-ref'].join('')} abcdefghijklmnopqrst`,
  projectIdKey: () => `${['project', '_id'].join('')} = "abcdefghijklmnopqrst"`,
  workflowSecret: () => `token: \${{ ${['secr', 'ets'].join('')}.DEPLOY_KEY }}`,
  workflowSupabaseSecret: () => `key: \${{ ${['secr', 'ets'].join('')}.${SU}_KEY }}`,
  workflowGithubToken: () =>
    `token: \${{ ${['secr', 'ets'].join('')}.${['GITHUB', 'TOKEN'].join('_')} }}`,
  bareTwentyLetters: () => 'checksum abcdefghijklmnopqrst end',
  // Stage 3 (R-3) samples.
  bracketSecret: () => `t: \${{ ${['secr', 'ets'].join('')}['DEPLOY'] }}`,
  bracketSecretDoubleQuoted: () => `t: \${{${['secr', 'ets'].join('')}["X"]}}`,
  bracketSecretSpaced: () => `t: \${{ ${['secr', 'ets'].join('')}[ 'X' ] }}`,
  bracketGithubToken: () =>
    `t: \${{ ${['secr', 'ets'].join('')}['${['GITHUB', 'TOKEN'].join('_')}'] }}`,
  bracketSupabaseSecret: () => `k = ${['secr', 'ets'].join('')}['${SU}_KEY']`,
  inheritSecrets: () => `    ${['secr', 'ets'].join('')}: ${['inh', 'erit'].join('')}`,
  inheritedValues: () => `    ${['secr', 'ets'].join('')}: ${['inh', 'erit'].join('')}ed-values`,
  splitSingle: () => `const u = 'https://x.${S}' + '.${['c', 'o'].join('')}';`,
  splitDouble: () => `const u = "https://x.${S}" + ".${['c', 'o'].join('')}";`,
  splitTemplate: () => `const u = \`https://x.${S}\` + \`.${['c', 'o'].join('')}\`;`,
  splitAcrossLines: () => `const u = 'https://x.${S}' +\n  '.${['c', 'o'].join('')}';`,
};
