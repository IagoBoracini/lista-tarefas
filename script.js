/* =========================================================
   Lista de Tarefas
   - Mantém o formato salvo em localStorage ("tarefas": [{ texto, concluida }]),
     então as tarefas já criadas continuam aparecendo.
   ========================================================= */

(function () {
    "use strict";

    // ---------- Elementos ----------

    const form = document.getElementById("formTarefa");
    const input = document.getElementById("tarefa");
    const botao = document.getElementById("botao");
    const lista = document.getElementById("lista");
    const btnLimpar = document.getElementById("btnLimpar");
    const info = document.getElementById("infotarefas");
    const filtros = document.querySelectorAll(".filtro");
    const indicador = document.getElementById("indicador");

    const painel = document.getElementById("painel");
    const progresso = document.getElementById("progresso");
    const anelAvanco = document.getElementById("anelAvanco");
    const percentual = document.getElementById("percentual");
    const mensagemDia = document.getElementById("mensagemDia");
    const diaSemana = document.getElementById("diaSemana");
    const diaMes = document.getElementById("diaMes");

    const cntTodas = document.getElementById("cntTodas");
    const cntPendentes = document.getElementById("cntPendentes");
    const cntConcluidas = document.getElementById("cntConcluidas");

    const vazio = document.getElementById("vazio");
    const vazioTitulo = document.getElementById("vazioTitulo");
    const vazioTexto = document.getElementById("vazioTexto");
    const erroCampo = document.getElementById("erroCampo");

    const toasts = document.getElementById("toasts");
    const dialogo = document.getElementById("dialogo");
    const btnTema = document.getElementById("btnTema");
    const icoLua = document.getElementById("icoLua");
    const icoSol = document.getElementById("icoSol");

    const CIRCUNFERENCIA = 2 * Math.PI * 52;
    const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)");

    // ---------- Estado ----------

    let tarefas = [];
    let filtroAtual = "todas";
    let primeiraRenderizacao = true;
    const nos = new Map(); // id -> <li>

    // ---------- Utilidades ----------

    function novoId() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    }

    function achar(id) {
        return tarefas.find(t => t.id === id);
    }

    function plural(n, singular, pluralTxt) {
        return n === 1 ? singular : pluralTxt;
    }

    function passaFiltro(tarefa) {
        if (filtroAtual === "pendentes") return !tarefa.concluida;
        if (filtroAtual === "concluidas") return tarefa.concluida;
        return true;
    }

    // ---------- Armazenamento ----------

    function salvarTarefas() {
        try {
            localStorage.setItem("tarefas", JSON.stringify(
                tarefas.map(t => ({ id: t.id, texto: t.texto, concluida: t.concluida }))
            ));
        } catch (e) {
            // sem armazenamento disponível: a lista continua funcionando na sessão
        }
    }

    function carregarTarefas() {
        try {
            const salvas = JSON.parse(localStorage.getItem("tarefas"));

            if (Array.isArray(salvas)) {
                tarefas = salvas
                    .filter(t => t && typeof t.texto === "string" && t.texto.trim() !== "")
                    .map(t => ({
                        id: typeof t.id === "string" ? t.id : novoId(),
                        texto: t.texto,
                        concluida: Boolean(t.concluida)
                    }));
            }
        } catch (e) {
            tarefas = [];
        }
    }

    // ---------- Data ----------

    function atualizarData() {
        const hoje = new Date();

        diaSemana.textContent = new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(hoje);
        diaMes.textContent = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(hoje);
    }

    // ---------- Lista ----------

    function criarNo(tarefa) {
        const li = document.createElement("li");
        li.className = "tarefa";
        li.dataset.id = tarefa.id;

        li.innerHTML =
            '<button type="button" class="check" aria-pressed="false">' +
            '<svg class="tique" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 7.5" pathLength="1"/></svg>' +
            "</button>" +
            '<span class="texto"></span>' +
            '<div class="acoes">' +
            '<button type="button" class="btn-icone btn-editar"><svg class="icone" aria-hidden="true"><use href="#i-pencil"/></svg></button>' +
            '<button type="button" class="btn-icone btn-excluir"><svg class="icone" aria-hidden="true"><use href="#i-trash"/></svg></button>' +
            "</div>";

        // Clicar na tarefa alterna entre pendente e concluída
        li.addEventListener("click", function (e) {
            if (e.target.closest(".acoes, .campo-edicao") || li.classList.contains("editando")) return;
            alternarTarefa(tarefa.id);
        });

        li.querySelector(".btn-editar").addEventListener("click", function (e) {
            e.stopPropagation();
            editarTarefa(tarefa.id);
        });

        li.querySelector(".btn-excluir").addEventListener("click", function (e) {
            e.stopPropagation();
            excluirTarefa(tarefa.id);
        });

        return li;
    }

    function atualizarNo(li, tarefa) {
        li.classList.toggle("concluida", tarefa.concluida);

        const texto = li.querySelector(".texto");
        if (texto && texto.textContent !== tarefa.texto) {
            texto.textContent = tarefa.texto;
        }

        const check = li.querySelector(".check");
        check.setAttribute("aria-pressed", String(tarefa.concluida));
        check.setAttribute("aria-label", tarefa.concluida
            ? "Marcar como pendente: " + tarefa.texto
            : "Marcar como concluída: " + tarefa.texto);

        li.querySelector(".btn-editar").setAttribute("aria-label", "Editar tarefa: " + tarefa.texto);
        li.querySelector(".btn-excluir").setAttribute("aria-label", "Excluir tarefa: " + tarefa.texto);
    }

    function removerNo(li) {
        let removido = false;

        const finalizar = () => {
            if (removido) return;
            removido = true;
            li.remove();
        };

        li.style.height = li.offsetHeight + "px";
        void li.offsetHeight; // força o navegador a registrar a altura antes da animação
        li.classList.add("saindo");

        li.addEventListener("transitionend", e => {
            if (e.propertyName === "height") finalizar();
        });
        setTimeout(finalizar, 500);
    }

    function renderizarLista() {
        const visiveis = tarefas.filter(passaFiltro);
        const idsVisiveis = new Set(visiveis.map(t => t.id));

        nos.forEach((li, id) => {
            if (!idsVisiveis.has(id)) {
                removerNo(li);
                nos.delete(id);
            }
        });

        visiveis.forEach((tarefa, indice) => {
            let li = nos.get(tarefa.id);

            if (!li) {
                li = criarNo(tarefa);
                nos.set(tarefa.id, li);

                li.classList.add("entrando");

                if (primeiraRenderizacao) {
                    li.style.animationDelay = Math.min(indice, 9) * 45 + "ms";
                }

                li.addEventListener("animationend", function fim(e) {
                    if (e.target !== li || e.animationName !== "entrar") return;
                    li.classList.remove("entrando");
                    li.style.animationDelay = "";
                    li.removeEventListener("animationend", fim);
                });
            }

            atualizarNo(li, tarefa);
        });

        // Garante a ordem correta dos itens, ignorando os que estão saindo
        let anterior = null;

        visiveis.forEach(tarefa => {
            const li = nos.get(tarefa.id);
            let alvo = anterior ? anterior.nextElementSibling : lista.firstElementChild;

            while (alvo && alvo !== li && alvo.classList.contains("saindo")) {
                alvo = alvo.nextElementSibling;
            }

            if (alvo !== li) {
                lista.insertBefore(li, alvo);
            }

            anterior = li;
        });

        atualizarVazio(visiveis.length);
    }

    function atualizarVazio(quantidade) {
        vazio.hidden = quantidade > 0;

        if (quantidade > 0) return;

        if (filtroAtual === "pendentes") {
            vazioTitulo.textContent = tarefas.length ? "Nenhuma tarefa pendente" : "Nada por aqui ainda";
            vazioTexto.textContent = tarefas.length
                ? "Tudo em dia. Aproveite o resto do dia."
                : "Escreva a primeira tarefa acima e pressione Enter.";
        } else if (filtroAtual === "concluidas") {
            vazioTitulo.textContent = "Nenhuma tarefa concluída";
            vazioTexto.textContent = "Clique em uma tarefa para marcá-la como concluída.";
        } else {
            vazioTitulo.textContent = "Nada por aqui ainda";
            vazioTexto.textContent = "Escreva a primeira tarefa acima e pressione Enter.";
        }
    }

    // ---------- Resumo e progresso ----------

    function animarNumero(elemento, de, para) {
        if (reduzirMovimento.matches || de === para) {
            elemento.textContent = para + "%";
            return;
        }

        const inicio = performance.now();
        const duracao = 700;

        function passo(agora) {
            const t = Math.min((agora - inicio) / duracao, 1);
            const suave = 1 - Math.pow(1 - t, 3);

            elemento.textContent = Math.round(de + (para - de) * suave) + "%";

            if (t < 1) requestAnimationFrame(passo);
        }

        requestAnimationFrame(passo);
    }

    function pulsar(elemento) {
        elemento.classList.remove("pulso");
        void elemento.offsetWidth;
        elemento.classList.add("pulso");
    }

    function definirContagem(elemento, valor) {
        if (elemento.textContent !== String(valor)) {
            elemento.textContent = valor;
            pulsar(elemento);
        }
    }

    function atualizarInfoTarefas() {
        const total = tarefas.length;
        const concluidas = tarefas.filter(t => t.concluida).length;
        const pendentes = total - concluidas;
        const pct = total ? Math.round((concluidas / total) * 100) : 0;

        info.textContent = concluidas + " de " + total + " " +
            plural(total, "tarefa concluída", "tarefas concluídas");

        if (total === 0) {
            mensagemDia.textContent = "Adicione a primeira tarefa para começar.";
        } else if (pendentes === 0) {
            mensagemDia.textContent = "Tudo concluído. Bom trabalho.";
        } else {
            mensagemDia.textContent = "Falta" + (pendentes === 1 ? "" : "m") + " " + pendentes + " " +
                plural(pendentes, "tarefa", "tarefas") + " para fechar a lista.";
        }

        anelAvanco.style.strokeDashoffset = CIRCUNFERENCIA * (1 - pct / 100);
        painel.classList.toggle("completo", total > 0 && pendentes === 0);

        const anterior = parseInt(progresso.getAttribute("aria-valuenow"), 10) || 0;
        animarNumero(percentual, anterior, pct);
        progresso.setAttribute("aria-valuenow", String(pct));

        definirContagem(cntTodas, total);
        definirContagem(cntPendentes, pendentes);
        definirContagem(cntConcluidas, concluidas);

        btnLimpar.disabled = concluidas === 0;
        btnLimpar.title = concluidas === 0
            ? "Nenhuma tarefa concluída para limpar"
            : "Remover todas as tarefas concluídas";
    }

    function renderizarTudo() {
        renderizarLista();
        atualizarInfoTarefas();
    }

    // ---------- Ações ----------

    function mostrarErro(mensagem) {
        erroCampo.textContent = mensagem;
        erroCampo.hidden = false;

        form.classList.add("invalido");
        form.classList.remove("tremer");
        void form.offsetWidth;
        form.classList.add("tremer");

        input.setAttribute("aria-invalid", "true");
        input.focus();
    }

    function limparErro() {
        erroCampo.hidden = true;
        form.classList.remove("invalido", "tremer");
        input.removeAttribute("aria-invalid");
    }

    function adicionarTarefa() {
        const texto = input.value.trim();

        if (texto === "") {
            mostrarErro("Escreva uma tarefa para adicionar.");
            return;
        }

        limparErro();

        const tarefa = { id: novoId(), texto: texto, concluida: false };
        tarefas.push(tarefa);

        salvarTarefas();

        input.value = "";
        input.focus();

        renderizarTudo();

        const li = nos.get(tarefa.id);

        if (li) {
            li.scrollIntoView({ block: "nearest", behavior: reduzirMovimento.matches ? "auto" : "smooth" });
        } else {
            toast("Tarefa adicionada às pendentes.");
        }
    }

    function alternarTarefa(id) {
        const tarefa = achar(id);
        if (!tarefa) return;

        tarefa.concluida = !tarefa.concluida;

        salvarTarefas();
        renderizarTudo();
    }

    function excluirTarefa(id) {
        const indice = tarefas.findIndex(t => t.id === id);
        if (indice === -1) return;

        const removida = tarefas.splice(indice, 1)[0];

        salvarTarefas();
        renderizarTudo();

        toast("Tarefa excluída.", {
            rotulo: "Desfazer",
            acao: function () {
                tarefas.splice(Math.min(indice, tarefas.length), 0, removida);
                salvarTarefas();
                renderizarTudo();
            }
        });
    }

    function editarTarefa(id) {
        const li = nos.get(id);
        const tarefa = achar(id);

        if (!li || !tarefa || li.classList.contains("editando")) return;

        const texto = li.querySelector(".texto");
        const campo = document.createElement("input");

        campo.type = "text";
        campo.className = "campo-edicao";
        campo.value = tarefa.texto;
        campo.setAttribute("aria-label", "Editar texto da tarefa");

        li.classList.add("editando");
        texto.replaceWith(campo);
        campo.focus();
        campo.select();

        let encerrado = false;

        function encerrar(confirmar) {
            if (encerrado) return;
            encerrado = true;

            const novoTexto = campo.value.trim();

            if (confirmar && novoTexto !== "" && novoTexto !== tarefa.texto) {
                tarefa.texto = novoTexto;
                salvarTarefas();
            }

            li.classList.remove("editando");
            campo.replaceWith(texto);
            atualizarNo(li, tarefa);
        }

        campo.addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                e.preventDefault();
                encerrar(true);
            } else if (e.key === "Escape") {
                e.preventDefault();
                encerrar(false);
            }
        });

        campo.addEventListener("blur", function () {
            encerrar(true);
        });
    }

    async function limparConcluidas() {
        const quantidade = tarefas.filter(t => t.concluida).length;

        if (quantidade === 0) {
            toast("Nenhuma tarefa concluída.");
            return;
        }

        const confirmou = await confirmar({
            titulo: "Limpar tarefas concluídas?",
            texto: quantidade + " " + plural(quantidade, "tarefa será removida", "tarefas serão removidas") +
                " da lista. Essa ação não pode ser desfeita.",
            rotulo: "Limpar concluídas"
        });

        if (!confirmou) return;

        tarefas = tarefas.filter(t => !t.concluida);

        salvarTarefas();
        renderizarTudo();

        toast(plural(quantidade, "Tarefa concluída removida.", "Tarefas concluídas removidas."));
    }

    // ---------- Filtros ----------

    function definirFiltro(botaoFiltro) {
        filtroAtual = botaoFiltro.dataset.filtro;

        filtros.forEach(btn => {
            const ativo = btn === botaoFiltro;
            btn.classList.toggle("ativo", ativo);
            btn.setAttribute("aria-pressed", String(ativo));
        });

        indicador.style.transform = "translateX(" + Array.from(filtros).indexOf(botaoFiltro) * 100 + "%)";

        renderizarLista();
    }

    // ---------- Avisos e confirmação ----------

    function toast(mensagem, opcoes) {
        const config = opcoes || {};
        const el = document.createElement("div");
        const texto = document.createElement("span");

        el.className = "toast";
        texto.textContent = mensagem;
        el.appendChild(texto);

        let fechado = false;

        function fechar() {
            if (fechado) return;
            fechado = true;
            el.classList.add("saindo");
            setTimeout(() => el.remove(), 260);
        }

        if (config.acao) {
            const acao = document.createElement("button");
            acao.type = "button";
            acao.textContent = config.rotulo || "Desfazer";
            acao.addEventListener("click", function () {
                config.acao();
                fechar();
            });
            el.appendChild(acao);
        }

        while (toasts.children.length >= 3) {
            toasts.firstElementChild.remove();
        }

        toasts.appendChild(el);
        setTimeout(fechar, config.tempo || 5000);
    }

    function confirmar(config) {
        if (typeof dialogo.showModal !== "function") {
            return Promise.resolve(window.confirm(config.titulo));
        }

        document.getElementById("dialogoTitulo2").textContent = config.titulo;
        document.getElementById("dialogoTexto").textContent = config.texto;
        document.getElementById("dialogoConfirmar").textContent = config.rotulo || "Confirmar";

        return new Promise(function (resolver) {
            function aoFechar() {
                dialogo.removeEventListener("close", aoFechar);
                resolver(dialogo.returnValue === "confirmar");
            }

            dialogo.returnValue = "";
            dialogo.addEventListener("close", aoFechar);
            dialogo.showModal();
        });
    }

    dialogo.addEventListener("click", function (e) {
        if (e.target === dialogo) dialogo.close("cancelar");
    });

    // ---------- Tema ----------

    function temaAtual() {
        return document.documentElement.dataset.tema ||
            (window.matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro");
    }

    function atualizarBotaoTema() {
        const escuro = temaAtual() === "escuro";

        // <svg> não tem a propriedade "hidden"; por isso usamos o atributo
        icoLua.toggleAttribute("hidden", escuro);
        icoSol.toggleAttribute("hidden", !escuro);
        btnTema.setAttribute("aria-label", escuro ? "Mudar para o tema claro" : "Mudar para o tema escuro");
    }

    btnTema.addEventListener("click", function () {
        const proximo = temaAtual() === "escuro" ? "claro" : "escuro";

        document.documentElement.dataset.tema = proximo;

        try {
            localStorage.setItem("tema", proximo);
        } catch (e) { }

        atualizarBotaoTema();
    });

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", atualizarBotaoTema);

    // ---------- Eventos ----------

    form.addEventListener("submit", function (e) {
        e.preventDefault();
        adicionarTarefa();
    });

    input.addEventListener("input", function () {
        if (!erroCampo.hidden) limparErro();
    });

    input.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
            input.value = "";
            limparErro();
        }
    });

    btnLimpar.addEventListener("click", limparConcluidas);

    filtros.forEach(function (botaoFiltro) {
        botaoFiltro.addEventListener("click", function () {
            definirFiltro(botaoFiltro);
        });
    });

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) atualizarData();
    });

    // ---------- Inicialização ----------

    window.addEventListener("DOMContentLoaded", function () {
        atualizarData();
        atualizarBotaoTema();
        carregarTarefas();
        renderizarTudo();

        primeiraRenderizacao = false;
    });

})();
