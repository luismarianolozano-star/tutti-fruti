import { sonidos } from "./sonidos.js";

export function crearTuttiUI({ onAccion }) {
  const $ = (id) => document.getElementById(id);

  let rondaRenderizada = 0;
  let ultimaFrase = "";
  let respuestasLocales = {};

  $("btn-voz").onclick = () => {
    const mudo = sonidos.alternarSilencio();
    $("btn-voz").textContent = mudo ? "🔇 Mudo" : "🔊 Voz";
  };

  $("btn-basta").onclick = () => {
    sonidos.canto();
    onAccion({ tipo: "BASTA_PARA_MI", respuestas: { ...respuestasLocales } });
  };

  $("btn-siguiente-ronda").onclick = () => onAccion({ tipo: "SIGUIENTE_RONDA" });
  $("btn-revancha").onclick = () => onAccion({ tipo: "REVANCHA" });

  function renderizar(estado, soyHost) {
    if (estado.fraseVoz && estado.fraseVoz !== ultimaFrase) {
      ultimaFrase = estado.fraseVoz;
      sonidos.hablar(estado.fraseVoz);
    }

    $("lbl-ronda-actual").textContent = `Ronda ${estado.rondaActual} / ${estado.totalRondas}`;
    $("lbl-letra-gigante").textContent = estado.letraActual;

    $("vista-escribiendo").classList.toggle("oculto", estado.fase !== "ESCRIBIENDO");
    $("vista-revision").classList.toggle("oculto", estado.fase !== "REVISION");
    $("vista-final").classList.toggle("oculto", estado.fase !== "FINAL");

    // --- FASE 1: ESCRIBIENDO ---
    if (estado.fase === "ESCRIBIENDO") {
      // Solo regenerar inputs cuando arranca una ronda nueva para no perder el foco del teclado
      if (rondaRenderizada !== estado.rondaActual) {
        rondaRenderizada = estado.rondaActual;
        respuestasLocales = {};
        estado.categorias.forEach((cat) => (respuestasLocales[cat] = ""));

        const cont = $("formulario-categorias");
        cont.innerHTML = estado.categorias
          .map(
            (cat) => `
            <div class="item-categoria">
              <label>${cat} (con ${estado.letraActual})</label>
              <input type="text" data-cat="${cat}" placeholder="${estado.letraActual}..." autocomplete="off" />
            </div>
          `
          )
          .join("");

        cont.querySelectorAll("input").forEach((inp) => {
          inp.oninput = () => {
            respuestasLocales[inp.dataset.cat] = inp.value;
            onAccion({ tipo: "ACTUALIZAR_RESPUESTAS", respuestas: { ...respuestasLocales } });
          };
        });
      }
    }

    // --- FASE 2: REVISIÓN DE PALABRAS ---
    if (estado.fase === "REVISION" && estado.tablaRevision) {
      $("banner-basta").textContent = `✋ ¡BASTA PARA MÍ! gritó ${estado.quienDijoBasta}`;

      $("btn-siguiente-ronda").classList.toggle("oculto", !soyHost);
      $("lbl-esperando-host").classList.toggle("oculto", soyHost);

      const contRev = $("contenedor-revision");
      contRev.innerHTML = estado.categorias
        .map((cat) => {
          const filasJugadores = estado.jugadores
            .map((jug) => {
              const info = estado.tablaRevision[jug.id].detalle[cat];
              const clasePts = info.puntos === 10 ? "pts-10" : info.puntos === 5 ? "pts-5" : "pts-0";
              return `
                <div class="fila-resp-jugador ${info.invalidada ? "invalidada" : ""}"
                     data-player="${jug.id}" data-cat="${cat}">
                  <span><strong>${jug.nombre}:</strong> <span class="palabra-resp">${info.texto}</span></span>
                  <span class="pts-badge ${clasePts}">+${info.puntos}</span>
                </div>
              `;
            })
            .join("");

          return `
            <div class="bloque-cat-rev">
              <h4>${cat}</h4>
              ${filasJugadores}
            </div>
          `;
        })
        .join("");

      contRev.querySelectorAll(".fila-resp-jugador").forEach((fila) => {
        fila.onclick = () => {
          sonidos.seleccionar();
          onAccion({
            tipo: "TOGGLE_INVALIDAR",
            targetPlayerId: fila.dataset.player,
            categoria: fila.dataset.cat
          });
        };
      });
    }

    // --- FASE 3: PODIO FINAL ---
    if (estado.fase === "FINAL") {
      sonidos.victoria();
      const ganador = estado.jugadores[0];
      $("titulo-podio").textContent = `¡GANÓ ${ganador.nombre.toUpperCase()}!`;
      $("btn-revancha").classList.toggle("oculto", !soyHost);

      $("tabla-podio").innerHTML = estado.jugadores
        .map(
          (j, idx) => `
          <div class="item-podio">
            <span>#${idx + 1} ${j.nombre}</span>
            <span style="color:#facc15;">${j.puntos} pts</span>
          </div>
        `
        )
        .join("");
    }
  }

  return { renderizar };
}
