# Hospital: atendimento, triagem e fila ao vivo

Demonstração interativa de um sistema para hospital público, com acesso separado para **recepção, enfermagem, médicos, pacientes e administração**.

> **O projeto completo é privado.** O back-end em Java, o banco de dados e as regras de segurança ficam em um repositório fechado. Aqui estão só a demonstração e o código dela, com pacientes e profissionais fictícios.

![Tela inicial, com a escolha do perfil](imagens/inicio.png)

## O que a demonstração mostra

- Quem chega recebe uma senha e passa pela triagem, que classifica o risco em **cinco cores**.
- A gravidade vem primeiro. Idosos, gestantes, crianças e pessoas com deficiência têm **preferência dentro da mesma cor**.
- Cada paciente tem **um único médico responsável**. Outro médico só entra por transferência ou em emergência, com justificativa e aviso.

## O que ela tem

- Cadastro de pacientes, chegada e senha
- Triagem com sinais vitais e alerta de espera acima do limite
- Prontuário com linha do tempo, prescrições e medicação aplicada
- Área do paciente com posição na fila, receitas e quem abriu os seus dados
- Painel público de chamadas, com voz, que mostra só senha, destino e sala
- Painel do administrador: movimento do plantão, equipe (adicionar, modificar e remover) e auditoria, sem nomes de pacientes
- Um único arquivo HTML, que funciona sem internet

![Área do médico](imagens/medico.png)

![Painel do administrador](imagens/equipe.png)

![Painel de chamadas](imagens/chamadas.png)

## Como rodar

Não precisa instalar nada. Baixe [`hospital.html`](hospital.html) pelo botão **Download raw file** e abra com dois cliques, ou use:

```bash
git clone https://github.com/SrDk19/hospital-demonstracao.git
cd hospital-demonstracao
```

Depois, abra `hospital.html` no navegador e escolha um perfil. Para trocar, use o campo **Ver como**, no topo.

Para ver a fila ao vivo, abra o arquivo em duas janelas, lado a lado, com um perfil em cada.

## Código

- `src/`: as telas, em React
- `demo/`: o servidor simulado, os dados fictícios e o script que junta tudo em um HTML

Para mudar algo e gerar o arquivo de novo, use Node 22.18 ou mais recente:

```bash
npm install
npm run build
```

## Testes

```bash
npm test
```

## Tecnologias

- **Demonstração:** React, TypeScript, HTML e CSS
- **Projeto completo (privado):** Java, Spring Boot, PostgreSQL, Next.js e TypeScript

## Dados e limites

As telas são as mesmas do projeto completo, e um servidor simulado dentro da página repete as principais regras. O que você digita fica só no seu navegador e é descartado quando a demonstração recomeça, após 6 horas ou pelo botão **Recomeçar**.

Esta versão aceita qualquer senha. No projeto completo, senha, segundo fator e permissões são conferidos no servidor e no banco de dados.

Projeto de estudo: não use em atendimento real nem informe dados de pacientes.

O arquivo inclui React (licença MIT), qrcode.react (ISC) e a fonte Atkinson Hyperlegible Next (SIL OFL 1.1).
