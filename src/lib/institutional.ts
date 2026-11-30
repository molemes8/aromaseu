import { formatBusinessDays } from "@/lib/format";
import type { StoreIdentification } from "@/lib/queries/store-identification";

export interface InstitutionalSection {
  heading: string;
  body: string[];
  items?: string[];
}

export interface InstitutionalContent {
  title: string;
  description: string;
  intro: string;
  sections: InstitutionalSection[];
}

export interface FaqItem {
  question: string;
  answer: string[];
}

export const INSTITUTIONAL_META = {
  sobre: {
    title: "Sobre a Aroma Seu",
    description:
      "Conheça a Aroma Seu: aromatizadores artesanais pensados para perfumar a casa e o dia a dia com delicadeza.",
  },
  contato: {
    title: "Contato e Atendimento",
    description:
      "Canais oficiais de atendimento da Aroma Seu por WhatsApp e e-mail, e informações sobre acompanhamento de pedidos.",
  },
  faq: {
    title: "Perguntas Frequentes",
    description:
      "Tire suas dúvidas sobre compra rápida sem cadastro, pagamento via Pix e cartão, cálculo de entrega e escolha de fragrâncias.",
  },
  entregas: {
    title: "Entregas e Prazos",
    description:
      "Entenda como calculamos o frete por CEP, o prazo de produção artesanal e os cuidados no envio dos seus aromatizadores.",
  },
  "trocas-e-devolucoes": {
    title: "Trocas e Devoluções",
    description:
      "Política de arrependimento em 7 dias corridos, trocas por avaria ou defeito e estorno conforme o Código de Defesa do Consumidor.",
  },
  privacidade: {
    title: "Política de Privacidade",
    description:
      "Saiba como a Aroma Seu protege seus dados pessoais em conformidade com a Lei Geral de Proteção de Dados (LGPD).",
  },
  termos: {
    title: "Termos de Compra",
    description:
      "Condições gerais de compra, pagamento, estoque, envio e atendimento na loja virtual da Aroma Seu.",
  },
} as const;

function buildIdentificationSummary(store: StoreIdentification): string[] {
  const parts: string[] = [];

  if (store.ownerName) {
    parts.push(`${store.storeName} — Responsável: ${store.ownerName}.`);
  } else {
    parts.push(`${store.storeName} — Aromatizadores artesanais.`);
  }

  const docAndLocation: string[] = [];
  if (store.formattedDocument) {
    docAndLocation.push(`${store.documentType}: ${store.formattedDocument}`);
  }
  if (store.cityState) {
    docAndLocation.push(`Origem: ${store.cityState}`);
  }
  if (docAndLocation.length > 0) {
    parts.push(`${docAndLocation.join(" · ")}.`);
  }

  return parts;
}

function buildContactChannelsInline(store: StoreIdentification): string {
  const channels: string[] = [];
  if (store.contactEmail) {
    channels.push(`e-mail ${store.contactEmail}`);
  }
  if (store.formattedWhatsapp) {
    channels.push(`WhatsApp ${store.formattedWhatsapp}`);
  }
  if (channels.length === 0) {
    return "nossos canais oficiais informados na página de Contato";
  }
  return channels.join(" ou ");
}

export function buildSobreContent(store: StoreIdentification): InstitutionalContent {
  const sections: InstitutionalSection[] = [
    {
      heading: "Cuidado artesanal em cada frasco",
      body: [
        `A ${store.storeName} nasceu do desejo de tornar os ambientes mais acolhedores por meio da memória olfativa. Nossos produtos são preparados de forma artesanal, em pequenos lotes, respeitando o tempo de elaboração e o acabamento de cada peça.`,
        "Acreditamos em uma perfumação equilibrada e elegante, pensada para acompanhar momentos reais da rotina — do descanso em casa aos trajetos do dia a dia.",
      ],
    },
    {
      heading: "Nossas linhas de produtos",
      body: [
        "Trabalhamos com quatro formas complementares de perfumar seus espaços, disponíveis conforme as fragrâncias e volumes ativos no catálogo:",
      ],
      items: [
        "Difusor de Varetas (250 ml e 500 ml): perfumação contínua e gradual para salas, quartos, lavabos e escritórios.",
        "Home Spray (250 ml e 500 ml): aplicação imediata para renovar o ambiente sempre que desejar receber visitas ou criar um clima acolhedor.",
        "Água de Lençóis (250 ml e 500 ml): toque suave pensado para roupas de cama, toalhas, cortinas e tecidos.",
        "Aromatizador para Carro (10 ml): formato compacto para levar sua fragrância preferida no interior do veículo.",
      ],
    },
    {
      heading: "Escolha consciente de fragrâncias",
      body: [
        "Cada pessoa sente e habita a própria casa de um jeito único. Se você está em dúvida sobre qual caminho olfativo combina mais com o seu momento, nosso quiz interativo ajuda a traduzir suas preferências e direciona você diretamente para os itens disponíveis dessa fragrância na loja.",
      ],
    },
    {
      heading: "Identificação oficial",
      body: buildIdentificationSummary(store),
    },
  ];

  return {
    ...INSTITUTIONAL_META.sobre,
    intro: `Produção artesanal, estética serena e fragrâncias criadas para vestir os seus ambientes.`,
    sections,
  };
}

export function buildEntregasContent(store: StoreIdentification): InstitutionalContent {
  const activeModes: string[] = [];
  if (store.pickupEnabled) {
    activeModes.push("Retirada local combinada diretamente com o ateliê após a confirmação do pedido.");
  }
  if (store.localDeliveryEnabled) {
    activeModes.push("Entrega local própria para faixas de CEP atendidas na região.");
  }
  if (store.carrierCorreiosEnabled || store.carrierMelhorEnvioEnabled) {
    activeModes.push(
      "Envio por transportadoras parceiras e/ou Correios, cotados automaticamente conforme o CEP de destino.",
    );
  }

  const productionNote =
    store.defaultProductionDays > 0
      ? `Atualmente, nosso prazo padrão de preparo artesanal é de ${formatBusinessDays(store.defaultProductionDays)} após a confirmação do pagamento (podendo variar caso algum item específico indique prazo próprio na página do produto). Esse tempo já aparece somado de forma transparente na estimativa exibida antes de fechar a compra.`
      : "O prazo estimado exibido na página do produto e no checkout já contempla o tempo de preparo artesanal do item somado ao prazo da modalidade de entrega escolhida, sempre contado em dias úteis a partir da confirmação do pagamento.";

  return {
    ...INSTITUTIONAL_META.entregas,
    intro:
      "Transparência no cálculo de frete, cuidado na embalagem de frascos e acompanhamento simples do seu pedido.",
    sections: [
      {
        heading: "Como o frete e o prazo são calculados",
        body: [
          "Você pode consultar o valor e o prazo estimado de entrega diretamente na página de qualquer produto ou na etapa de checkout bastando informar o seu CEP.",
          "O cálculo leva em conta o CEP de destino e o peso e dimensões consolidados dos itens da sua sacola.",
        ],
      },
      {
        heading: "Prazo de produção artesanal",
        body: [productionNote],
      },
      {
        heading: "Modalidades de entrega",
        body:
          activeModes.length > 0
            ? [
                "As opções disponíveis para o seu endereço são apresentadas automaticamente ao informar o CEP no checkout, podendo contemplar:",
              ]
            : [
                "As modalidades disponíveis para a sua região são exibidas automaticamente ao informar o CEP no checkout. Caso não apareça uma opção automática para a sua localidade, fale conosco pelos canais de atendimento para verificarmos a disponibilidade.",
              ],
        items: activeModes.length > 0 ? activeModes : undefined,
      },
      {
        heading: "Rastreio e acompanhamento",
        body: [
          "Assim que o pagamento é confirmado, você recebe um link exclusivo de acompanhamento do pedido. Quando o pacote é despachado com código de rastreio, atualizamos essa página e enviamos o código para que você acompanhe todo o trajeto.",
        ],
      },
      {
        heading: "Conferência no recebimento",
        body: [
          "Embalamos cada pedido com proteção reforçada, especialmente para os frascos de vidro. Ainda assim, recomendamos atenção no ato da entrega:",
        ],
        items: [
          "Verifique se a caixa externa não apresenta sinais evidentes de violação, vazamento ou impacto severo.",
          "Caso perceba avaria externa grave no momento da entrega pela transportadora, recuse o recebimento e anote o motivo no comprovante.",
          `Se identificar qualquer dano ao abrir a embalagem, fotografe a caixa e o produto e entre em contato por ${buildContactChannelsInline(store)} para providenciarmos a solução rapidamente.`,
        ],
      },
    ],
  };
}

export function buildTrocasContent(store: StoreIdentification): InstitutionalContent {
  const contactText = buildContactChannelsInline(store);

  return {
    ...INSTITUTIONAL_META["trocas-e-devolucoes"],
    intro:
      "Nossa política respeita integralmente o Código de Defesa do Consumidor (Lei nº 8.078/1990), com atendimento humano e direto.",
    sections: [
      {
        heading: "Direito de arrependimento ( até 7 dias corridos )",
        body: [
          "Conforme o artigo 49 do Código de Defesa do Consumidor, em compras realizadas fora do estabelecimento físico você pode desistir da compra no prazo de até 7 (sete) dias corridos contados a partir da data de recebimento do pedido.",
          "Por se tratar de produtos cosméticos/aromatizadores de uso em ambientes e tecidos, para exercer a devolução por arrependimento é necessário que:",
        ],
        items: [
          "O produto esteja sem uso, com o volume original preservado e sem violação do lacre ou válvula, quando aplicável.",
          "O frasco, varetas, rótulos e embalagem original estejam íntegros e acompanhados dos acessórios enviados.",
          `A solicitação seja comunicada dentro do prazo de 7 dias corridos através de ${contactText}, informando o número do pedido.`,
        ],
      },
      {
        heading: "Produtos com avaria no transporte ou defeito",
        body: [
          "Caso algum item chegue quebrado, com vazamento decorrente do transporte ou apresente defeito de fabricação (como falha na válvula spray), faremos a reposição ou o reembolso sem custo adicional de frete para você.",
          `Entre em contato por ${contactText} em até 7 dias corridos após o recebimento (ou até 30 dias corridos no caso de vício aparente conforme o art. 26 do CDC), enviando o número do pedido e fotos nítidas da embalagem e do item afetado.`,
        ],
      },
      {
        heading: "Como funciona a devolução e o reembolso",
        body: [
          "Após o contato inicial, orientaremos o envio reverso ou coleta conforme a modalidade de entrega da sua região. Assim que o item retornar ao ateliê e passar pela conferência de integridade (ou imediatamente após validação das fotos nos casos de avaria em trânsito dispensada de retorno), processamos a restituição:",
        ],
        items: [
          "Pagamentos via Pix: estorno realizado diretamente para a conta de origem da transação por meio do Mercado Pago.",
          "Pagamentos via cartão de crédito: solicitação de estorno enviada à administradora do cartão via Mercado Pago, podendo constar como crédito na fatura atual ou subsequente conforme a data de fechamento do seu cartão.",
        ],
      },
    ],
  };
}

export function buildPrivacidadeContent(store: StoreIdentification): InstitutionalContent {
  const controllerLines = buildIdentificationSummary(store);
  const contactText = buildContactChannelsInline(store);

  return {
    ...INSTITUTIONAL_META.privacidade,
    intro:
      "Explicamos de forma transparente quais dados coletamos, por que precisamos deles e como garantimos seus direitos previstos na Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).",
    sections: [
      {
        heading: "1. Controlador dos dados",
        body: [
          "O tratamento dos dados pessoais coletados nesta loja virtual é realizado por:",
          ...controllerLines,
        ],
      },
      {
        heading: "2. Coleta mínima e dados tratados",
        body: [
          "Adotamos o princípio da necessidade da LGPD: você não precisa criar senha nem cadastro permanente para comprar. Coletamos apenas os dados indispensáveis para processar, faturar e entregar seu pedido:",
        ],
        items: [
          "Dados de identificação e contato: nome completo, endereço de e-mail, telefone/WhatsApp e CPF (exigido para emissão de documento fiscal, despacho logístico e prevenção à fraude nos pagamentos).",
          "Dados de entrega: CEP, logradouro, número, complemento, bairro, cidade, estado e ponto de referência opcional.",
          "Dados do pedido: itens adquiridos, valores, histórico de status e código de rastreio.",
        ],
      },
      {
        heading: "3. Segurança no pagamento",
        body: [
          "A Aroma Seu não coleta, não processa e jamais armazena números completos de cartão de crédito, códigos de segurança (CVV) ou senhas bancárias em seu banco de dados.",
          "Toda a etapa de pagamento (Pix ou cartão) ocorre diretamente no ambiente seguro e criptografado do Mercado Pago, que nos informa apenas a confirmação de aprovação ou recusa da transação.",
        ],
      },
      {
        heading: "4. Finalidades e bases legais",
        body: [
          "Seus dados são utilizados exclusivamente para: (a) execução do contrato de compra e venda e entrega dos produtos solicitados; (b) envio de comunicações transacionais sobre confirmação de pagamento e rastreio do pedido; (c) cumprimento de obrigações legais, fiscais e regulatórias; e (d) prevenção à fraude e segurança da operação.",
        ],
      },
      {
        heading: "5. Compartilhamento estrito com operadores essenciais",
        body: [
          "Não comercializamos dados pessoais. Compartilhamos apenas as informações estritamente necessárias com parceiros que viabilizam a sua compra:",
        ],
        items: [
          "Intermediação de pagamentos: Mercado Pago, para processamento seguro de Pix e cartão.",
          "Logística e transporte: Correios, Melhor Envio e transportadoras/entregadores selecionados, quando aplicável à modalidade escolhida.",
          "Infraestrutura tecnológica: serviços de banco de dados (Supabase), hospedagem web e envio de e-mails transacionais do pedido (Resend).",
        ],
      },
      {
        heading: "6. Cookies e preferências de navegação",
        body: [
          "Utilizamos armazenamento local essencial no seu navegador apenas para manter os itens da sua sacola de compras e registrar suas preferências.",
          "Ferramentas opcionais de análise de tráfego (como Google Analytics) ou mensuração de campanhas (como Meta Pixel), quando habilitadas no site, só são carregadas após o seu consentimento explícito no banner de privacidade, podendo ser revisadas ou desativadas a qualquer momento pelo botão “Preferências de cookies” no rodapé.",
        ],
      },
      {
        heading: "7. Seus direitos como titular e canal de contato",
        body: [
          "Nos termos do artigo 18 da LGPD, você pode solicitar a qualquer momento: confirmação da existência de tratamento, acesso aos seus dados, correção de dados incompletos ou desatualizados, informações sobre compartilhamento, revogação de consentimento e eliminação de dados desnecessários (respeitados os prazos legais de guarda fiscal e contratual).",
          `Para exercer seus direitos ou esclarecer dúvidas sobre privacidade, fale diretamente com o responsável pelo tratamento através de ${contactText}.`,
        ],
      },
    ],
  };
}

export function buildTermosContent(store: StoreIdentification): InstitutionalContent {
  return {
    ...INSTITUTIONAL_META.termos,
    intro:
      "Condições claras e objetivas aplicáveis às compras realizadas na loja virtual oficial da Aroma Seu, em conformidade com o Decreto nº 7.962/2013 e o Código de Defesa do Consumidor.",
    sections: [
      {
        heading: "1. Identificação do fornecedor",
        body: buildIdentificationSummary(store),
      },
      {
        heading: "2. Produtos, variações e disponibilidade",
        body: [
          "Os aromatizadores apresentados no site possuem preços expressos em Reais (R$), calculados de acordo com a variação selecionada (combinação de produto, fragrância e volume). O valor do frete não está incluso no preço do produto e é calculado separadamente antes da finalização do pedido.",
          "A disponibilidade de estoque é controlada em tempo real. A simples inclusão de um item na sacola não garante reserva de estoque nem de preço até a efetiva conclusão do checkout e confirmação do pagamento.",
        ],
      },
      {
        heading: "3. Pedidos, pagamento e cancelamento automático",
        body: [
          "Ao finalizar o checkout, você será direcionado ao ambiente seguro do Mercado Pago para pagamento via Pix ou cartão de crédito. O pedido entra em preparo artesanal somente após a confirmação automática de aprovação enviada pelo provedor de pagamento.",
          "Pedidos cujo pagamento não seja aprovado ou confirmado dentro do prazo de vencimento do meio selecionado poderão ser cancelados automaticamente, liberando os itens para outros clientes.",
        ],
      },
      {
        heading: "4. Cupons promocionais",
        body: [
          "Cupons de desconto eventualmente disponibilizados pela marca possuem prazo de validade, regras de pedido mínimo e limite de utilizações próprios, não sendo cumulativos entre si na mesma compra.",
        ],
      },
      {
        heading: "5. Endereço de entrega e retirada",
        body: [
          "O preenchimento correto do CEP, endereço completo e dados de contato no checkout é de responsabilidade do comprador. Caso o pedido retorne ao remetente por endereço incorreto, incompleto ou ausência reiterada nas tentativas de entrega, um novo envio dependerá de confirmação do endereço e eventual pagamento de novo frete.",
        ],
      },
      {
        heading: "6. Propriedade intelectual e legislação aplicável",
        body: [
          `Todo o conteúdo deste site — incluindo nome ${store.storeName}, textos, fotografias e identidade visual — é protegido pela legislação brasileira de propriedade intelectual, sendo vedada sua reprodução comercial sem autorização prévia.`,
          "Estes Termos são regidos pelas leis da República Federativa do Brasil, ficando assegurado o foro do domicílio do consumidor para dirimir eventuais controvérsias, nos termos do Código de Defesa do Consumidor.",
        ],
      },
    ],
  };
}

export function buildFaqItems(store: StoreIdentification): FaqItem[] {
  const productionAnswer =
    store.defaultProductionDays > 0
      ? `Na página de cada produto e no checkout, basta digitar o seu CEP para consultar as opções e valores disponíveis. Nosso prazo padrão de preparo artesanal atual é de ${formatBusinessDays(store.defaultProductionDays)} após a confirmação do pagamento, e o prazo total exibido na cotação já soma produção + transporte.`
      : "Na página de cada produto e no checkout, basta digitar o seu CEP para ver as modalidades e valores disponíveis. O prazo estimado exibido já soma o tempo de preparo artesanal do item ao prazo de transporte em dias úteis após a confirmação do pagamento.";

  return [
    {
      question: "Preciso criar conta e senha para comprar?",
      answer: [
        "Não. Nossa compra foi desenhada para ser rápida e sem burocracia: você escolhe seus produtos, informa apenas os dados necessários para entrega e nota/registro do pedido no checkout e segue direto para o pagamento.",
      ],
    },
    {
      question: "Quais são as formas de pagamento e meus dados estão seguros?",
      answer: [
        "Aceitamos Pix e cartão de crédito processados pelo Mercado Pago. Seus dados de cartão são digitados diretamente no ambiente criptografado do Mercado Pago e nunca ficam armazenados no site da Aroma Seu.",
      ],
    },
    {
      question: "Como são calculados o valor do frete e o prazo de entrega?",
      answer: [productionAnswer],
    },
    {
      question: "Como acompanho o status e o rastreio do meu pedido?",
      answer: [
        "Logo após concluir o pedido (e também por e-mail quando o pagamento é confirmado), você recebe um link exclusivo de acompanhamento. Assim que o pedido é enviado, o código de rastreio passa a aparecer nessa mesma página.",
      ],
    },
    {
      question: "Como descobrir qual fragrância combina mais comigo?",
      answer: [
        "Você pode responder ao nosso quiz rápido clicando em “Descubra sua fragrância” no menu da loja. Ao final das perguntas, indicamos o aroma que mais harmoniza com o seu estilo e abrimos a loja já filtrada nessa fragrância.",
      ],
    },
    {
      question: "E se eu precisar trocar ou desistir da compra?",
      answer: [
        "Você conta com até 7 dias corridos após o recebimento para exercer o direito de arrependimento (com o produto sem uso e lacrado), além de suporte imediato caso ocorra qualquer avaria no transporte. Veja todos os detalhes na página de Trocas e Devoluções.",
      ],
    },
  ];
}
