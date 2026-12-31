/**
 * O app.json descreve o app oficial. Com APP_VARIANT=teste, sai um segundo app,
 * com nome e identificador próprios: enquanto a conta Apple for a individual, o
 * identificador oficial não pode ser registrado nela, porque ficaria preso.
 * O eas.json define a variável; fora do EAS, use `pnpm ios`, que também define.
 */
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'teste') return config;

  return {
    ...config,
    name: `${config.name} teste`,
    ios: { ...config.ios, bundleIdentifier: `${config.ios.bundleIdentifier}.teste` },
    android: { ...config.android, package: `${config.android.package}.teste` },
    extra: { ...config.extra, versaoDeTeste: true },
  };
};
