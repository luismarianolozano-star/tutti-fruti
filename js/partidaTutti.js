
import {cumpleLetraBasica, validarConDiccionario } from "./validadorTutti.js";


const LETRAS_DISPONIBLES = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J",
  "L", "M", "N", "O", "P", "R", "S", "T", "U", "V", "Z"
];

// Normaliza texto para comparar respuestas (quita acentos, espacios extra y pasa a minúsculas)
function normalizarTexto(texto) {
  return (texto || "")
    .toString()
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function crearPartidaTutti({ jugadoresLobby, categorias, totalRondas = 5, onActualizarAsincrono }) {
  const estado = {
    categorias: [...categorias],
    totalRondas: Number(totalRondas),
    rondaActual: 0,
    letrasUsadas: [],
    letraActual: "",
    fase: "ESCRIBIENDO", // "ESCRIBIENDO" | "REVISION" | "FINAL"
    jugadores: jugadoresLobby.map((j) => ({
      id: j.id,
      nombre: j.nombre,
      avatar: j.avatar,
      puntos: 0
    })),
    respuestasRonda: new Map(), // playerId -> { [categoria]: string }
    invalidadas: new Set(),     // "playerId|categoria"
    quienDijoBasta: "",
    fraseVoz: ""
  };

  function sortearNuevaLetra() {
    const libres = LETRAS_DISPONIBLES.filter((l) => !estado.letrasUsadas.includes(l));
    const pool = libres.length > 0 ? libres : LETRAS_DISPONIBLES;
    const elegida = pool[Math.floor(Math.random() * pool.length)];
    estado.letrasUsadas.push(elegida);
    return elegida;
  }

  function iniciarNuevaRonda() {
    estado.rondaActual += 1;
    estado.letraActual = sortearNuevaLetra();
    estado.fase = "ESCRIBIENDO";
    estado.respuestasRonda.clear();
    estado.invalidadas.clear();
    estado.quienDijoBasta = "";

    // Inicializar respuestas vacías para todos
    estado.jugadores.forEach((j) => {
      const obj = {};
      estado.categorias.forEach((cat) => (obj[cat] = ""));
      estado.respuestasRonda.set(j.id, obj);
    });

    estado.fraseVoz = `Ronda ${estado.rondaActual}. ¡Letra ${estado.letraActual}! ¡A escribir!`;
  }

  // Calcula puntaje de la ronda actual (10 única, 5 repetida, 0 vacía/letra incorrecta/invalidada)
  function calcularTablaRevision() {
    const letraNorm = normalizarTexto(estado.letraActual);
    const tabla = {}; // playerId -> { totalRonda, detalle: { [cat]: { texto, puntos, invalidada } } }

    estado.jugadores.forEach((j) => {
      tabla[j.id] = { totalRonda: 0, detalle: {} };
    });

    estado.categorias.forEach((cat) => {
      // 1. Contar cuántas veces aparece cada palabra válida en esta categoría
      const conteoPalabras = new Map();

      estado.jugadores.forEach((j) => {
        const respRaw = estado.respuestasRonda.get(j.id)?.[cat] || "";
        const norm = normalizarTexto(respRaw);
        const esInvalidada = estado.invalidadas.has(`${j.id}|${cat}`);
        const empiezaBien = norm.length >= 2 && norm.startsWith(letraNorm);

        if (empiezaBien && !esInvalidada) {
          conteoPalabras.set(norm, (conteoPalabras.get(norm) || 0) + 1);
        }
      });

      // 2. Asignar 10, 5 o 0 puntos a cada jugador
      estado.jugadores.forEach((j) => {
        const respRaw = estado.respuestasRonda.get(j.id)?.[cat] || "";
        const norm = normalizarTexto(respRaw);
        const esInvalidada = estado.invalidadas.has(`${j.id}|${cat}`);
        const empiezaBien = norm.length >= 2 && norm.startsWith(letraNorm);

        let pts = 0;
        if (empiezaBien && !esInvalidada) {
          const repeticiones = conteoPalabras.get(norm) || 0;
          pts = repeticiones > 1 ? 5 : 10;
        }

        tabla[j.id].detalle[cat] = {
          texto: respRaw.trim() || "—",
          puntos: pts,
          invalidada: esInvalidada
        };
        tabla[j.id].totalRonda += pts;
      });
    });

    return tabla;
  }

  function procesarAccion(playerId, accion) {
    const jugador = estado.jugadores.find((j) => j.id === playerId);
    if (!jugador) return false;

    // 1. Sincronizar lo que va escribiendo cada jugador en tiempo real
    if (accion.tipo === "ACTUALIZAR_RESPUESTAS") {
      if (estado.fase !== "ESCRIBIENDO") return false;
      estado.respuestasRonda.set(playerId, { ...accion.respuestas });
      return false; // No hace falta redibujar a todos en cada tecla
    }

    // 2. Alguien apretó "¡BASTA PARA MÍ!"
     if (accion.tipo === "BASTA_PARA_MI") {
   if (estado.fase !== "ESCRIBIENDO") return false;
   if (accion.respuestas) {
     estado.respuestasRonda.set(playerId, { ...accion.respuestas });
   }
   estado.fase = "VALIDANDO";
   estado.quienDijoBasta = jugador.nombre;
   estado.fraseVoz = `¡Basta para mí! Gritó ${jugador.nombre}. Verificando respuestas...`;

   // Validar todas las respuestas en paralelo con Wikipedia
   const promesas = [];
   estado.jugadores.forEach((j) => {
     estado.categorias.forEach((cat) => {
       const resp = estado.respuestasRonda.get(j.id)?.[cat] || "";
       if (!cumpleLetraBasica(resp, estado.letraActual)) {
         estado.invalidadas.add(`${j.id}|${cat}`);
       } else {
         promesas.push(
           validarConDiccionario(resp, estado.letraActual, cat).then((res) => {
             if (!res.valida) estado.invalidadas.add(`${j.id}|${cat}`);
           })
         );
       }
     });
   });

   Promise.all(promesas).then(() => {
     estado.fase = "REVISION";
     if (onActualizarAsincrono) onActualizarAsincrono();
   });

   return true;
 }


    // 3. Invalidar o rehabilitar una palabra dudosa en la revisión
    if (accion.tipo === "TOGGLE_INVALIDAR") {
      if (estado.fase !== "REVISION") return false;
      const clave = `${accion.targetPlayerId}|${accion.categoria}`;
      if (estado.invalidadas.has(clave)) {
        estado.invalidadas.delete(clave);
      } else {
        estado.invalidadas.add(clave);
      }
      estado.fraseVoz = "";
      return true;
    }

    // 4. Confirmar puntos de la ronda y pasar a la siguiente letra (o finalizar)
    if (accion.tipo === "SIGUIENTE_RONDA") {
      if (estado.fase !== "REVISION") return false;
      const tabla = calcularTablaRevision();
      estado.jugadores.forEach((j) => {
        j.puntos += tabla[j.id].totalRonda;
      });

      if (estado.rondaActual >= estado.totalRondas) {
        estado.fase = "FINAL";
        const ganador = [...estado.jugadores].sort((a, b) => b.puntos - a.puntos)[0];
        estado.fraseVoz = `¡Fin del Tutti Frutti! Ganó ${ganador.nombre} con ${ganador.puntos} puntos`;
      } else {
        iniciarNuevaRonda();
      }
      return true;
    }

    // 5. Revancha desde cero
    if (accion.tipo === "REVANCHA") {
      estado.rondaActual = 0;
      estado.letrasUsadas = [];
      estado.jugadores.forEach((j) => (j.puntos = 0));
      iniciarNuevaRonda();
      return true;
    }

    return false;
  }

  function obtenerEstadoParaJugador(playerId) {
    const tablaRevision = estado.fase === "REVISION" ? calcularTablaRevision() : null;
    const podio = [...estado.jugadores].sort((a, b) => b.puntos - a.puntos);

    return {
      fase: estado.fase,
      rondaActual: estado.rondaActual,
      totalRondas: estado.totalRondas,
      letraActual: estado.letraActual,
      categorias: estado.categorias,
      jugadores: podio,
      misRespuestas: estado.respuestasRonda.get(playerId) || {},
      quienDijoBasta: estado.quienDijoBasta,
      tablaRevision,
      fraseVoz: estado.fraseVoz ? `${estado.fraseVoz} #${Date.now()}` : ""
    };
  }

  iniciarNuevaRonda();

  return {
    procesarAccion,
    obtenerEstadoParaJugador
  };
}
