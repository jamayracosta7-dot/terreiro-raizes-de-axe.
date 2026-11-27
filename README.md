# Terreiro Raízes de Axé — versão 0.7

## O que entrou nesta versão
- Tela inicial para entrar com @ do Instagram.
- Cada @ é cadastrado uma única vez no servidor.
- O navegador recebe um token de acesso e o guarda localmente para permitir retornos no mesmo dispositivo/navegador.
- Aparência do personagem salva no cadastro do servidor e enviada aos outros jogadores conectados.
- Cargos básicos protegidos no servidor: somente a conta proprietária pode nomear cargos.
- O proprietário padrão é `@erick`. Antes de publicar, configure `OWNER_HANDLE` com o @ correto do criador.

## Como executar
1. Instale Node.js 18 ou superior.
2. Nesta pasta, execute `npm install`.
3. Execute `npm start`.
4. Abra `http://localhost:3000`.

## Importante sobre o @ do Instagram
Este projeto **não se conecta ao Instagram** e não confirma que o jogador é dono daquele perfil. O @ é apenas um identificador escolhido no jogo. O primeiro cadastro reserva o nome.
O token fica no armazenamento do navegador. Se o jogador apagar os dados do navegador ou trocar de aparelho, poderá perder o acesso àquele cadastro. Para produção, adicione recuperação de conta e autenticação real.

## Dados
Os cadastros ficam em `data/accounts.json`. O servidor precisa de armazenamento persistente para manter os cadastros após reinicializações/deploys. Alguns serviços gratuitos apagam arquivos locais ao reiniciar ou redeployar.

## Próximos passos
- Banco de dados persistente hospedado.
- Recuperação segura de conta.
- Painel de moderação e denúncias.
- Sincronização mais completa dos avatares e das funções sociais.
