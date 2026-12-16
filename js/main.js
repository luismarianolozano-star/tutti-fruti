import { crearRed } from "./red.js";
import { crearPartidaTutti } from "./partidaTutti.js";
import { crearTuttiUI } from "./tuttiUI.js";
import { AVATARES_BASE, procesarFotoArchivo, guardarAvatarPreset, obtenerAvatarGuardado } from "./avatares.js";

const $ = (id) => document.getElementById(id);

const CATEGORIAS_BASE = ["Nombre", "Animal", "País / Ciudad", "Color", "Fruta / Verdura", "Objeto"];
let categoriasActivas = [...CATEGORIAS_BASE];
let totalRondasElegidas = 5;
let avatarActual = obtenerAvatarGuardado();
let jugadoresSala = [];
let partida = null;

document.getElementById("btn-volver-portal").onclick = (e) => {
  const enJuego = document.getElementById("pantalla-inicio").classList.contains("oculto");
  if (enJuego && !confirm("¿Seguro que querés salir de la partida y volver al menú de juegos?")) {
    e.preventDefault();
  }
};
const tuttiUI = crearTuttiUI({
  onAccion(accion) {
    red.enviarAccionJuego(accion);
  }
});

const red = crearRed({
  onJugadorEntra(jugador) {
    if (jugadoresSala.length >= 10) return false;
    jugadoresSala.push(jugador);
    red.difundirLobby({ totalRondas: totalRondasElegidas, categorias: categoriasActivas, jugadores: jugadoresSala });
    return true;
  },
  onJugadorSale(id) {
    jugadoresSala = jugadoresSala.filter((j) => j.id !== id);
    red.difundirLobby({ totalRondas: totalRondasElegidas, categorias: categoriasActivas, jugadores: jugadoresSala });
  },
  onPedidoCambioEquipo() {},
  onEstadoLobby(estado) {
    renderizarLobby(estado);
  },
  onIniciarJuego() {
    $("pantalla-lobby").classList.add("oculto");
    $("pantalla-juego").classList.remove("oculto");
  },
  onEstadoPartida(estadoPartida) {
    tuttiUI.renderizar(estadoPartida, red.soyHost());
  },
  onAccionJuego(playerId, accion) {
    if (partida && partida.procesarAccion(playerId, accion)) {
      red.difundirEstadoPartida(partida);
    }
  },
  onError(msg) {
    alert(msg);
  }
});

// --- Avatares ---
function renderAvatar(av, grande = false) {
  const inner = av.startsWith("data:image") ? `<img src="${av}" />` : av;
  return `<div class="avatar-circulo ${grande ? "grande" : ""}">${inner}</div>`;
}
function actualizarPreview() {
  $("preview-avatar").outerHTML = renderAvatar(avatarActual, true).replace('class="avatar-circulo', 'id="preview-avatar" class="avatar-circulo');
}
$("lista-presets").innerHTML = AVATARES_BASE.map((a) => `<button type="button" class="btn-preset" data-e="${a.emoji}">${a.emoji}</button>`).join("");
$("lista-presets").querySelectorAll(".btn-preset").forEach((b) => {
  b.onclick = () => { avatarActual = guardarAvatarPreset(b.dataset.e); actualizarPreview(); };
});
$("input-foto").onchange = async (e) => {
  if (e.target.files[0]) { avatarActual = await procesarFotoArchivo(e.target.files[0]); actualizarPreview(); }
};
actualizarPreview();

// --- Categorías y Rondas ---
function pintarChipsCategorias() {
  const cont = $("chips-categorias");
  cont.innerHTML = CATEGORIAS_BASE.map(
    (c) => `<button type="button" class="chip-cat ${categoriasActivas.includes(c) ? "activa" : ""}" data-cat="${c}">${c}</button>`
  ).join("");

  cont.querySelectorAll(".chip-cat").forEach((btn) => {
    btn.onclick = () => {
      const cat = btn.dataset.cat;
      if (categoriasActivas.includes(cat)) {
        if (categoriasActivas.length > 2) categoriasActivas = categoriasActivas.filter((x) => x !== cat);
      } else {
        categoriasActivas.push(cat);
      }
      pintarChipsCategorias();
    };
  });
}
pintarChipsCategorias();

$("btn-agregar-cat").onclick = () => {
  const nueva = $("input-nueva-cat").value.trim();
  if (!nueva || CATEGORIAS_BASE.includes(nueva)) return;
  CATEGORIAS_BASE.push(nueva);
  categoriasActivas.push(nueva);
  $("input-nueva-cat").value = "";
  pintarChipsCategorias();
};

$("selector-rondas").querySelectorAll(".opcion").forEach((btn) => {
  btn.onclick = () => {
    $("selector-rondas").querySelectorAll(".opcion").forEach((b) => b.classList.remove("activa"));
    btn.classList.add("activa");
    totalRondasElegidas = Number(btn.dataset.valor);
  };
});

// --- Navegación y Sala ---
$("btn-abrir-crear").onclick = () => { $("menu-principal").classList.add("oculto"); $("panel-crear").classList.remove("oculto"); };
$("btn-volver-crear").onclick = () => { $("panel-crear").classList.add("oculto"); $("menu-principal").classList.remove("oculto"); };
$("btn-abrir-unir").onclick = () => { $("menu-principal").classList.add("oculto"); $("panel-unir").classList.remove("oculto"); };
$("btn-volver-unir").onclick = () => { $("panel-unir").classList.add("oculto"); $("menu-principal").classList.remove("oculto"); };

$("btn-confirmar-crear").onclick = async () => {
  const nombre = $("input-nombre").value.trim();
  if (!nombre) return alert("Escribí tu nombre");
  jugadoresSala = [];
  const codigo = await red.crearSala(nombre, avatarActual);
  $("pantalla-inicio").classList.add("oculto");
  $("pantalla-lobby").classList.remove("oculto");
  $("lbl-codigo").textContent = codigo;
};

$("btn-conectar").onclick = async () => {
  const nombre = $("input-nombre").value.trim();
  const codigo = $("input-codigo").value.trim();
  if (!nombre || codigo.length < 4) return alert("Completá tu nombre y código");
  const codigoOk = await red.unirseASala(nombre, avatarActual, codigo);
  $("pantalla-inicio").classList.add("oculto");
  $("pantalla-lobby").classList.remove("oculto");
  $("lbl-codigo").textContent = codigoOk;
};

$("btn-empezar").onclick = () => {
  partida = crearPartidaTutti({
    jugadoresLobby: jugadoresSala,
    categorias: categoriasActivas,
    totalRondas: totalRondasElegidas,
    onActualizarAsincrono: () => red.difundirEstadoPartida(partida)
  });
  red.difundirInicioJuego();
  red.difundirEstadoPartida(partida);
};

function renderizarLobby(estado) {
  $("lbl-rondas-lobby").textContent = `${estado.totalRondas} Rondas`;
  $("lbl-cats-lobby").textContent = `${estado.categorias.length} Categorías`;
  $("titulo-jugadores-lobby").textContent = `Jugadores en sala (${estado.jugadores.length}/10)`;

  $("lista-jugadores-lobby").innerHTML = estado.jugadores
    .map((j) => `<li>${renderAvatar(j.avatar)}<span>${j.nombre}</span></li>`)
    .join("");

  if (red.soyHost()) {
    const listo = estado.jugadores.length >= 2;
    $("btn-empezar").classList.remove("oculto");
    $("btn-empezar").disabled = !listo;
    $("btn-empezar").textContent = listo ? "¡Sortear Primera Letra!" : "Esperando al menos 2 jugadores...";
  }
}
