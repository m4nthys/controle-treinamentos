# Domínio personalizado (a fazer)

Hoje o sistema responde em `https://d1gq7z75twtlw.cloudfront.net`, com o certificado da Amazon
(`*.cloudfront.net`). Este documento descreve como passar para um nome da Marlabs, por exemplo
`treinamentos.marlabs.com`. O nome final ainda não foi decidido.

## O que é preciso

| Peça | Quem faz | Para que serve |
| --- | --- | --- |
| Certificado público no ACM (`us-east-1`) | nós, pelo Terraform | Prova ao navegador que o site é mesmo `treinamentos.marlabs.com`. Gratuito e renovado pela AWS. |
| CNAME de validação | time global (DNS de `marlabs.com`) | Prova à AWS que a Marlabs autorizou a nossa conta a emitir o certificado. |
| CNAME do site | time global (DNS de `marlabs.com`) | Faz o nome levar até o CloudFront. |

### Por que dois CNAMEs

- **O CNAME do site** só leva o navegador até o CloudFront. Lá, o navegador exige um certificado com
  o nome `treinamentos.marlabs.com`. Sem certificado, o navegador dá erro de segurança, e o próprio
  CloudFront recusa configurar o nome.
- **O CNAME de validação** é o que libera esse certificado. Antes de emitir um certificado com o nome
  da Marlabs, a AWS gera um código aleatório, único para a nossa conta, e espera encontrá-lo no DNS de
  `marlabs.com`. Só quem administra o DNS consegue colocá-lo lá. O CNAME do site não serve de prova:
  ele aponta para um endereço público do CloudFront e não diz nada sobre a nossa conta.
- O CNAME de validação **fica no DNS para sempre**: a AWS o consulta a cada renovação anual.

A alternativa ao CNAME de validação é a validação por e-mail (`admin@`, `hostmaster@`, `webmaster@`
de `marlabs.com`). Ela também depende do time global e exige alguém aprovar um e-mail a cada
renovação, então não compensa.

### A CA do Netskope não serve

Na rede da Marlabs, o certificado do site aparece como emitido por `ca.marlabs.eu.goskope.com`.
É o Netskope, que inspeciona o HTTPS e reassina as páginas com uma CA que o TI instalou nas
máquinas da empresa. O certificado verdadeiro continua sendo o da Amazon (fora da rede da empresa,
o emissor aparece como Amazon RSA 2048). A CA do Netskope não serve para o domínio: só é aceita
nas máquinas da empresa, e a chave dela não sai do Netskope.

## Passo a passo

1. **Escolher o nome** (ex.: `treinamentos.marlabs.com`).
2. **Pedir o certificado.** Acrescentar ao Terraform:
   - `aws_acm_certificate` em `us-east-1`, com `validation_method = "DNS"`;
   - um output com o CNAME de validação (`domain_validation_options`).

   Rodar `plan` e `apply` e anotar o CNAME do output.
3. **Abrir um único chamado** no time global com os dois registros:

   | Tipo | Nome | Valor |
   | --- | --- | --- |
   | CNAME | `_<código>.treinamentos.marlabs.com` (do output) | `_<código>.acm-validations.aws` (do output) |
   | CNAME | `treinamentos.marlabs.com` | `d1gq7z75twtlw.cloudfront.net` |

   O ACM espera a validação por até **72 horas**. Se o chamado demorar mais, o pedido expira:
   peça de novo (sem custo) e confira se o CNAME de validação mudou antes de cobrar o time global.
4. **Esperar o certificado ficar `ISSUED`** (minutos depois de o CNAME existir).
5. **Ligar o domínio no CloudFront** (`infra/terraform/cloudfront.tf`):
   - `aliases = ["treinamentos.marlabs.com"]`;
   - em `viewer_certificate`, trocar `cloudfront_default_certificate` por `acm_certificate_arn`,
     `ssl_support_method = "sni-only"` e `minimum_protocol_version = "TLSv1.2_2021"`;
   - opcional: um `aws_acm_certificate_validation` para o apply esperar o certificado.

   Rodar `plan` e `apply`.
6. **Testar** `https://treinamentos.marlabs.com` e atualizar o endereço no `infra/README.md`.

O endereço `*.cloudfront.net` continua funcionando. A aplicação não muda: site e API seguem no
mesmo endereço, sem CORS e sem nova configuração no build.
