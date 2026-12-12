# Carlo OBD Hub

Crie um app pra central eletrônica de carros , leitor de injeção via obd2

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://motor-mind-diagnostic.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/2fbd4633-6619-46aa-8afe-f0783507b572).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Atualizações Android

O APK 1.3 consulta a versão pública mais recente ao abrir. Em **Ajustes → Verificar atualização** também há consulta manual. Sem internet ou publicação válida, mostra a indisponibilidade e mantém o monitoramento; nunca instala automaticamente.

A primeira instalação do verificador exige baixar um novo APK pelo GitHub Actions. Depois, releases `android-<versionCode>` com arquivo `motor-protegido-<versionCode>.apk` oferecem download direto dentro do app. O Android confirma a instalação, que deve ser feita estacionado.

Para habilitar releases, configure no repositório GitHub o segredo de Actions `MOTOR_APK_KEYSTORE_BASE64`: conteúdo Base64 de um **debug.keystore persistente**, com alias `androiddebugkey` e senha padrão `android`. Não salve a chave no código. Preserve um backup privado. O workflow restaura essa chave antes de compilar e só publica releases quando ela está configurada. Para distribuição comercial, migre para chave de produção gerenciada com segurança.

APKs antigos gerados em runners sem uma chave persistente podem ter assinaturas diferentes: o Android pode recusar atualização sobre eles. Não desinstale sem preservar suas configurações. A compatibilidade precisa ser verificada no aparelho.

Ao mudar de versão, atualize `versionCode`/`versionName` no Android e `APP_VERSION` na edição web; a compilação verifica a correspondência. Releases são imutáveis: uma correção precisa de um novo versionCode.

Para compilar localmente, atualize o projeto pelo repositório, instale as dependências, gere a edição web e execute `npx cap sync android` antes da compilação Android.
