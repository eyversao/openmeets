//! Declaración de intentos desde el teléfono del coach. Port de servidor/declaraciones.mjs y web/js/nucleo/declaraciones.js.
//! Todo vive en meet.privado.coach: { modo, codigos: { CODIGO: { aid } | { club } }, items, presentes }.
use crate::acceso::Limitador;
use crate::api::*;
use crate::js::*;
use crate::validar::*;
use axum::body::Body;
use axum::http::{Method, Response};
use serde_json::{Value, json};
use std::sync::OnceLock;

const MODOS: [&str; 3] = ["mesa", "auto", "apagada"];
const ALFABETO: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const MAX_ITEMS: usize = 200;
const INCREMENTO: f64 = 2.5;
const PLAZO_D3_CAMBIOS: f64 = 2.0;

/* ====================== Reglas puras ====================== */

pub fn codigo_de_texto(texto: &str) -> String {
    let s = texto.trim();
    let c: Vec<char> = s.chars().collect();
    let hallado = (0..c.len().saturating_sub(2)).find_map(|i| {
        if (c[i] == '?' || c[i] == '&') && c[i + 1] == 'c' && c[i + 2] == '=' {
            let r: String = c[i + 3..].iter().take_while(|x| x.is_ascii_alphanumeric() || **x == '-').collect();
            if r.is_empty() { None } else { Some(r) }
        } else {
            None
        }
    });
    let k: String = hallado.unwrap_or_else(|| s.to_string()).to_uppercase().chars().filter(|x| !x.is_whitespace() && *x != '-').collect();
    if (6..=12).contains(&k.chars().count()) && k.chars().all(|x| x.is_ascii_uppercase() || x.is_ascii_digit()) { k } else { String::new() }
}

fn inactivo(a: &Value) -> bool {
    a["estado"] == "retirado" || a["estado"] == "no_presentado"
}

fn compite(a: &Value, lev: &str) -> bool {
    match a["levantes"].as_array() {
        Some(l) => l.iter().any(|x| x == lev),
        None => LEVS.contains(&lev),
    }
}

pub fn primer_pendiente(a: &Value, lev: &str) -> i32 {
    for n in 0..3usize {
        let i = &a["intentos"][lev][n];
        if i.is_null() || i["r"].is_null() {
            return n as i32;
        }
    }
    -1
}

fn peso_minimo(a: &Value, lev: &str, n: usize) -> f64 {
    let previos: Vec<&Value> = a["intentos"][lev].as_array().map(|l| l.iter().take(n).filter(|i| num_o_cero(&i["kg"]) > 0.0 && !i["r"].is_null()).collect()).unwrap_or_default();
    match previos.last() {
        None => 0.0,
        Some(u) => num_o_cero(&u["kg"]) + if u["r"] == 1 { INCREMENTO } else { 0.0 },
    }
}

fn bloqueo_cambio(i: &Value, nuevo: f64, minimo: f64) -> String {
    if nuevo > 0.0 && nuevo < minimo {
        return format!("El reglamento pide al menos {} kg", num_str(minimo));
    }
    let kg = num_o_cero(&i["kg"]);
    if kg > 0.0 && num_o_cero(&i["cambios"]) >= 1.0 && nuevo < kg {
        return format!("Ya se cambió una vez: solo puede subir de {} kg", num_str(kg));
    }
    String::new()
}

fn plazo_restante(vivo: &Value, aid: &str, ahora: i64) -> Option<f64> {
    if !truthy(&vivo["siguienteHasta"]) || vivo["juzgado"]["aid"] != aid {
        return None;
    }
    Some((js_to_number(&vivo["siguienteHasta"]) - ahora as f64).max(0.0))
}

/// `Ok(kg)` si puede pedirse ese peso; `Err(motivo)` si no. `mesa`: la mesa acepta (sin plazo ni bloqueo de tarima).
pub fn validar_declaracion(meet: &Value, a: &Value, lev: &Value, n: &Value, kg: Option<f64>, ahora: i64, vivo: &Value, mesa: bool) -> Result<f64, String> {
    if a.is_null() {
        return Err("No encuentro a ese atleta".into());
    }
    if truthy(&meet["cerrado"]) {
        return Err("El meet ya terminó".into());
    }
    let Some(lev) = lev.as_str().filter(|l| LEVS.contains(l) && compite(a, l)) else { return Err("Ese atleta no compite en ese levantamiento".into()) };
    if inactivo(a) {
        return Err("Este atleta está retirado o no se presentó".into());
    }
    let Some(kg) = kg.filter(|k| *k > 0.0 && *k <= 1000.0) else { return Err("Escribe un peso válido".into()) };
    let n = n.as_f64().filter(|x| x.fract() == 0.0 && *x >= 0.0 && *x < 3.0).map(|x| x as usize);
    let Some(n) = n.filter(|n| *n as i32 == primer_pendiente(a, lev)) else { return Err("Solo puedes declarar el siguiente intento de ese levantamiento".into()) };
    let i = &a["intentos"][lev][n];
    let fed = if truthy(&meet["federacion"]) { js_string(&meet["federacion"]) } else { "IPF".to_string() };
    let paso = if truthy(&i["rec"]) { crate::calculo::paso_record(&fed) } else { INCREMENTO };
    let k = kg / paso;
    if (k - k.round()).abs() >= 1e-6 {
        return Err(format!("El peso debe ir de {} en {} kg", num_str(paso), num_str(paso)));
    }
    let b = bloqueo_cambio(i, kg, peso_minimo(a, lev, n));
    if !b.is_empty() {
        return Err(b);
    }
    if num_o_cero(&i["kg"]) == kg {
        return Err("Ese peso ya está declarado".into());
    }
    let cambio = num_o_cero(&i["kg"]) > 0.0;
    if cambio && lev == "D" && n == 2 && num_o_cero(&i["cambios"]) >= PLAZO_D3_CAMBIOS {
        return Err(format!("El tercer peso muerto admite {} cambios como máximo", num_str(PLAZO_D3_CAMBIOS)));
    }
    if !mesa {
        if vivo["actual"]["aid"] == a["id"] && vivo["lev"] == lev && js_to_number(&vivo["actual"]["n"]) == n as f64 && !vivo["actual"]["n"].is_null() {
            return Err("Ya está llamado a la tarima: pide el cambio a la mesa".into());
        }
        let aid = a["id"].as_str().unwrap_or("");
        if vivo["lev"] == lev && vivo["juzgado"]["aid"] == aid && n as f64 == js_to_number(&vivo["juzgado"]["n"]) + 1.0 && plazo_restante(vivo, aid, ahora) == Some(0.0) {
            return Err("Pasó el minuto para declarar: pide el cambio a la mesa".into());
        }
    }
    Ok(kg)
}

/// Pone el peso (crea los intentos que falten) y cuenta el cambio. Devuelve el peso anterior.
pub fn aplicar_declaracion(a: &mut Value, lev: &str, n: usize, kg: f64) -> Value {
    if !a["intentos"].is_object() {
        a["intentos"] = json!({});
    }
    if !a["intentos"][lev].is_array() {
        a["intentos"][lev] = json!([]);
    }
    let Some(l) = a["intentos"][lev].as_array_mut() else { return Value::Null };
    while l.len() <= n {
        l.push(json!({"kg": null, "r": null, "rec": false, "alFinal": false}));
    }
    let i = &mut l[n];
    let antes = i["kg"].clone();
    let actual = num_o_cero(&i["kg"]);
    if actual > 0.0 && kg != actual {
        i["cambios"] = nv(num_o_cero(&i["cambios"]) + 1.0);
    }
    i["kg"] = nv(kg);
    antes
}

/* ====================== Datos ====================== */

pub(crate) fn leer_coach(m: &Value) -> Value {
    let c = &m["privado"]["coach"];
    json!({
        "modo": if c["modo"].as_str().is_some_and(|s| MODOS.contains(&s)) { c["modo"].clone() } else { json!("mesa") },
        "codigos": if c["codigos"].is_object() { c["codigos"].clone() } else { json!({}) },
        "items": if c["items"].is_array() { c["items"].clone() } else { json!([]) },
        "presentes": if c["presentes"].is_object() { c["presentes"].clone() } else { json!({}) },
    })
}

fn coach_de(m: &mut Value) -> &mut Value {
    if !m["privado"].is_object() {
        m["privado"] = json!({});
    }
    if !m["privado"]["coach"].is_object() {
        m["privado"]["coach"] = json!({});
    }
    let c = &mut m["privado"]["coach"];
    if !c["modo"].as_str().is_some_and(|s| MODOS.contains(&s)) {
        c["modo"] = json!("mesa");
    }
    if !c["codigos"].is_object() {
        c["codigos"] = json!({});
    }
    if !c["items"].is_array() {
        c["items"] = json!([]);
    }
    if !c["presentes"].is_object() {
        c["presentes"] = json!({});
    }
    c
}

fn club_de(a: &Value) -> String {
    js_string_vacio(&a["club"]).trim().to_lowercase()
}

pub(crate) fn aids_de(m: &Value, auth: &Value) -> Vec<String> {
    let l = m["atletas"].as_array().cloned().unwrap_or_default();
    let ok = |a: &Value| match auth["aid"].as_str() {
        Some(aid) => a["id"] == aid,
        None => club_de(a) == js_string_vacio(&auth["club"]).to_lowercase(),
    };
    l.iter().filter(|a| ok(a)).filter_map(|a| a["id"].as_str().map(str::to_string)).collect()
}

fn vista_item(x: &Value) -> Value {
    json!({"id": x["id"], "aid": x["aid"], "nombre": x["nombre"], "lev": x["lev"], "n": x["n"], "kg": x["kg"], "de": x["de"], "estado": x["estado"], "ts": x["ts"]})
}

fn buscar<'a>(m: &'a Value, aid: &str) -> &'a Value {
    m["atletas"].as_array().and_then(|l| l.iter().find(|a| a["id"] == aid)).unwrap_or(&Value::Null)
}

fn codigo_nuevo(existe: &dyn Fn(&str) -> bool) -> String {
    loop {
        let c: String = (0..8).map(|_| ALFABETO[entero_aleatorio(ALFABETO.len() as u32) as usize] as char).collect();
        if !existe(&c) {
            return c;
        }
    }
}

fn fallos() -> &'static Limitador {
    static L: OnceLock<Limitador> = OnceLock::new();
    L.get_or_init(|| Limitador::nuevo(10, 60000))
}
fn declara() -> &'static Limitador {
    static L: OnceLock<Limitador> = OnceLock::new();
    L.get_or_init(|| Limitador::nuevo(20, 60000))
}

/* ====================== Rutas ====================== */

pub async fn atender(ctx: &mut Ctx) -> R<Option<Response<Body>>> {
    let p = ctx.partes.clone();
    let g = |i: usize| p.get(i).map(String::as_str);
    if g(0) != Some("meets") || !(g(2) == Some("coach") || g(2) == Some("declaraciones")) {
        return Ok(None);
    }
    let id = g(1).unwrap_or("").to_string();
    if !es_id_seguro(&id) {
        return mal(404, "No encuentro ese meet");
    }
    let m = ctx.meet_visible(&id)?;
    let app = ctx.app.clone();
    let metodo = ctx.metodo.clone();
    let sub = g(3).map(str::to_string);
    let emitir = |item: &Value| app.tiempo.emitir(&id, &json!({"tipo": "declaracion", "item": vista_item(item)}));

    /* ---------- teléfono del coach ---------- */
    if g(2) == Some("coach") {
        let Some(sub) = sub.filter(|s| s == "entrar" || s == "declarar") else { return mal(404, "Ruta desconocida") };
        if metodo != Method::POST || p.len() != 4 {
            return mal(404, "Ruta desconocida");
        }
        let b = ctx.cuerpo(1024).await?;
        if !b.is_object() {
            return mal(400, "Cuerpo no válido");
        }
        let codigo = codigo_de_texto(b["codigo"].as_str().unwrap_or(""));
        let c = leer_coach(&m);
        let auth = if codigo.is_empty() { Value::Null } else { c["codigos"][codigo.as_str()].clone() };
        if auth.is_null() {
            if !fallos().intentar(&ctx.ip_s()) {
                return mal(429, "Demasiados códigos incorrectos. Espera un minuto.");
            }
            return mal(403, "Ese código no es válido. Pídele a la mesa el QR o el código de nuevo.");
        }
        let aids = aids_de(&m, &auth);
        if sub == "entrar" {
            let nombre = match auth["aid"].as_str() { Some(aid) => buscar(&m, aid)["nombre"].as_str().unwrap_or("").to_string(), None => js_string_vacio(&auth["club"]) };
            let items: Vec<Value> = {
                let l: Vec<&Value> = c["items"].as_array().unwrap().iter().filter(|x| x["aid"].as_str().is_some_and(|a| aids.iter().any(|y| y == a))).collect();
                l[l.len().saturating_sub(30)..].iter().map(|x| vista_item(x)).collect()
            };
            return Ok(Some(json_resp(200, &json!({"ok": true, "tipo": if auth["aid"].is_string() { "atleta" } else { "club" }, "nombre": nombre, "modo": c["modo"], "aids": aids, "items": items, "ahora": ahora_ms()}))));
        }
        if c["modo"] == "apagada" {
            return mal(403, "La mesa no recibe declaraciones desde el teléfono en este meet.");
        }
        if !declara().intentar(&format!("{}|{}", ctx.ip_s(), codigo)) {
            return mal(429, "Demasiadas declaraciones seguidas. Espera unos segundos.");
        }
        let Some(aid) = b["aid"].as_str().filter(|a| es_id_seguro(a) && aids.iter().any(|y| y == a)).map(str::to_string) else { return mal(403, "Ese atleta no es de tu código") };
        let kg = num(&b["kg"], 0.0, 1000.0);
        let a = buscar(&m, &aid).clone();
        let vivo = m["vivo"][js_string_vacio(&a["plataforma"]).as_str()].clone();
        let kg = match validar_declaracion(&m, &a, &b["lev"], &b["n"], kg, ahora_ms(), &vivo, false) { Ok(k) => k, Err(e) => return mal(422, e) };
        let lev = b["lev"].as_str().unwrap_or("").to_string();
        let n = b["n"].as_f64().unwrap_or(0.0) as usize;
        let mut item = Value::Null;
        ctx.guardar(&id, |mm| {
            let nombre = js_string_vacio(&buscar(mm, &aid)["nombre"]);
            let de = buscar(mm, &aid)["intentos"][lev.as_str()][n]["kg"].clone();
            let auto = coach_de(mm)["modo"] == "auto";
            let cc = coach_de(mm);
            if let Some(l) = cc["items"].as_array_mut() {
                l.retain(|x| !(x["estado"] == "pendiente" && x["aid"] == aid.as_str() && x["lev"] == lev.as_str() && js_to_number(&x["n"]) == n as f64));
            }
            item = json!({"id": hex_aleatorio(4), "aid": aid, "nombre": nombre, "lev": lev, "n": n, "kg": nv(kg), "de": de, "ts": ahora_ms(), "estado": "pendiente"});
            if auto {
                if let Some(at) = mm["atletas"].as_array_mut().and_then(|l| l.iter_mut().find(|x| x["id"] == aid.as_str())) {
                    aplicar_declaracion(at, &lev, n, kg);
                }
                item["estado"] = json!("aplicada");
                anotar(mm, &format!("{nombre}: {lev} {} · {} kg declarado desde el teléfono", n + 1, num_str(kg)));
            }
            if let Some(l) = coach_de(mm)["items"].as_array_mut() {
                l.push(item.clone());
                if l.len() > MAX_ITEMS {
                    let sobra = l.len() - MAX_ITEMS;
                    l.drain(0..sobra);
                }
            }
            Ok(())
        })?;
        if item["estado"] == "aplicada" {
            if let Some(m2) = app.almacen.leer(&id) {
                app.tiempo.emitir(&id, &json!({"tipo": "atleta", "atleta": buscar(&m2, &aid)}));
            }
        }
        emitir(&item);
        return Ok(Some(json_resp(200, &json!({"ok": true, "estado": item["estado"], "item": vista_item(&item)}))));
    }

    /* ---------- mesa ---------- */
    ctx.requiere_org()?;
    let lista = |m: &Value| {
        let c = leer_coach(m);
        let codigos: Vec<Value> = c["codigos"].as_object().map(|o| o.iter().map(|(k, v)| { let mut x = json!({"codigo": k}); if let Some(f) = v.as_object() { for (a, b) in f { x[a.as_str()] = b.clone(); } } x }).collect()).unwrap_or_default();
        json!({"ok": true, "modo": c["modo"], "codigos": codigos, "items": c["items"].as_array().unwrap().iter().map(vista_item).collect::<Vec<_>>(), "presentes": c["presentes"]})
    };
    let Some(sub) = sub else {
        if metodo != Method::GET {
            return mal(405, "Método no permitido");
        }
        return Ok(Some(json_resp(200, &lista(&m))));
    };

    if sub == "config" && p.len() == 4 {
        if metodo != Method::PUT {
            return mal(405, "Método no permitido");
        }
        let b = ctx.cuerpo(1024).await?;
        let Some(modo) = b["modo"].as_str().filter(|s| MODOS.contains(s)).map(str::to_string) else { return mal(400, "Modo no válido") };
        ctx.guardar(&id, |mm| { coach_de(mm)["modo"] = json!(modo); Ok(()) })?;
        return Ok(Some(json_resp(200, &json!({"ok": true, "modo": modo}))));
    }

    if sub == "codigos" && p.len() == 4 {
        if metodo != Method::POST {
            return mal(405, "Método no permitido");
        }
        let b = ctx.cuerpo(1024).await?;
        if !b.is_object() {
            return mal(400, "Cuerpo no válido");
        }
        ctx.guardar(&id, |mm| {
            let atletas: Vec<Value> = mm["atletas"].as_array().cloned().unwrap_or_default();
            let c = coach_de(mm);
            let igual = |x: &Value, k: &Value| if k["aid"].is_string() { x["aid"] == k["aid"] } else { x["club"] == k["club"] };
            let tiene = |c: &Value, k: &Value| c["codigos"].as_object().is_some_and(|o| o.values().any(|x| igual(x, k)));
            let poner = |c: &mut Value, k: Value| {
                let viejos: Vec<String> = c["codigos"].as_object().map(|o| o.iter().filter(|(_, x)| igual(x, &k)).map(|(cod, _)| cod.clone()).collect()).unwrap_or_default();
                if let Some(o) = c["codigos"].as_object_mut() {
                    for v in viejos { o.shift_remove(&v); }
                }
                let cod = codigo_nuevo(&|x| c["codigos"].get(x).is_some());
                c["codigos"][cod.as_str()] = k;
            };
            if let Some(r) = b["revocar"].as_str() {
                let r = codigo_de_texto(r);
                if let Some(o) = c["codigos"].as_object_mut() { o.shift_remove(&r); }
            } else if b["todos"] == true {
                for a in &atletas {
                    let k = json!({"aid": a["id"]});
                    if !tiene(c, &k) { poner(c, k); }
                }
            } else if !b["aid"].is_null() {
                let Some(aid) = b["aid"].as_str().filter(|s| es_id_seguro(s) && atletas.iter().any(|a| a["id"] == *s)) else { return mal(404, "No encuentro ese atleta") };
                let k = json!({"aid": aid});
                if truthy(&b["regenerar"]) || !tiene(c, &k) { poner(c, k); }
            } else if !b["club"].is_null() {
                let club = txt(&b["club"], 80);
                if club.is_empty() { return mal(400, "Falta el club"); }
                let k = json!({"club": club});
                if truthy(&b["regenerar"]) || !tiene(c, &k) { poner(c, k); }
            } else {
                return mal(400, "Indica «todos», «aid» o «club»");
            }
            if c["codigos"].as_object().map(|o| o.len()).unwrap_or(0) > MAX_ATLETAS + 200 {
                return mal(400, "Demasiados códigos");
            }
            Ok(())
        })?;
        let m2 = app.almacen.leer(&id).unwrap_or(m);
        return Ok(Some(json_resp(200, &lista(&m2))));
    }

    if sub == "presente" && p.len() == 4 {
        if metodo != Method::POST {
            return mal(405, "Método no permitido");
        }
        let b = ctx.cuerpo(1024).await?;
        let Some(aid) = b["aid"].as_str().filter(|s| es_id_seguro(s) && !buscar(&m, s).is_null()).map(str::to_string) else { return mal(404, "No encuentro ese atleta") };
        let ts = ahora_ms();
        ctx.guardar(&id, |mm| {
            coach_de(mm)["presentes"][aid.as_str()] = json!(ts);
            if let Some(a) = mm["atletas"].as_array_mut().and_then(|l| l.iter_mut().find(|x| x["id"] == aid.as_str())) {
                if a["estado"] == "no_presentado" {
                    if let Some(o) = a.as_object_mut() { o.shift_remove("estado"); }
                }
            }
            Ok(())
        })?;
        let a = app.almacen.leer(&id).map(|m2| buscar(&m2, &aid).clone()).unwrap_or(Value::Null);
        app.tiempo.emitir(&id, &json!({"tipo": "atleta", "atleta": a}));
        return Ok(Some(json_resp(200, &json!({"ok": true, "presente": ts, "atleta": a}))));
    }

    if p.len() == 4 && metodo == Method::PATCH {
        let b = ctx.cuerpo(1024).await?;
        let Some(estado) = b["estado"].as_str().filter(|s| *s == "aceptada" || *s == "rechazada").map(str::to_string) else { return mal(400, "Estado no válido") };
        let Some(previo) = leer_coach(&m)["items"].as_array().and_then(|l| l.iter().find(|x| x["id"] == sub.as_str()).cloned()) else { return mal(404, "No encuentro esa declaración") };
        if previo["estado"] != "pendiente" {
            return mal(409, "Esa declaración ya está resuelta");
        }
        if estado == "aceptada" {
            let a = buscar(&m, previo["aid"].as_str().unwrap_or(""));
            if let Err(e) = validar_declaracion(&m, a, &previo["lev"], &previo["n"], previo["kg"].as_f64(), ahora_ms(), &Value::Null, true) {
                return mal(409, e);
            }
        }
        ctx.guardar(&id, |mm| {
            let (lev, n, kg, aid) = (js_string_vacio(&previo["lev"]), js_to_number(&previo["n"]) as usize, js_to_number(&previo["kg"]), js_string_vacio(&previo["aid"]));
            let mut de = Value::Null;
            let mut nombre = String::new();
            if estado == "aceptada" {
                if let Some(a) = mm["atletas"].as_array_mut().and_then(|l| l.iter_mut().find(|x| x["id"] == aid.as_str())) {
                    de = aplicar_declaracion(a, &lev, n, kg);
                    nombre = js_string_vacio(&a["nombre"]);
                }
                anotar(mm, &format!("{nombre}: {lev} {} · {} kg aceptado por la mesa", n + 1, num_str(kg)));
            }
            if let Some(x) = coach_de(mm)["items"].as_array_mut().and_then(|l| l.iter_mut().find(|x| x["id"] == sub.as_str())) {
                x["estado"] = json!(estado);
                if estado == "aceptada" { x["de"] = de; }
            }
            Ok(())
        })?;
        let m2 = app.almacen.leer(&id).unwrap_or(m);
        if estado == "aceptada" {
            app.tiempo.emitir(&id, &json!({"tipo": "atleta", "atleta": buscar(&m2, previo["aid"].as_str().unwrap_or(""))}));
        }
        let item = leer_coach(&m2)["items"].as_array().and_then(|l| l.iter().find(|x| x["id"] == sub.as_str()).cloned()).unwrap_or(Value::Null);
        emitir(&item);
        return Ok(Some(json_resp(200, &json!({"ok": true, "item": vista_item(&item)}))));
    }
    mal(404, "Ruta desconocida")
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn atleta() -> Value {
        json!({"id": "a1", "nombre": "Ana", "intentos": {"S": [{"kg": 100, "r": 1}, {"kg": null, "r": null}, {"kg": null, "r": null}], "B": [], "D": []}})
    }

    #[test]
    fn reglas() {
        let m = json!({"federacion": "IPF"});
        let a = atleta();
        let v = |lev: &str, n: i64, kg: f64| validar_declaracion(&m, &a, &json!(lev), &json!(n), Some(kg), 0, &Value::Null, false);
        assert_eq!(v("S", 1, 102.5), Ok(102.5));
        assert!(v("S", 1, 100.0).is_err()); // tras un válido hay que subir
        assert!(v("S", 1, 103.0).is_err()); // no es múltiplo de 2,5
        assert!(v("S", 2, 110.0).is_err()); // no es el siguiente
        assert!(v("B", 0, 60.0).is_ok());
        assert_eq!(codigo_de_texto("https://x/meets/a/coach?c=abcd2345"), "ABCD2345");
        assert_eq!(codigo_de_texto("ab"), "");
    }

    #[test]
    fn plazo_y_tarima() {
        let m = json!({});
        let a = atleta();
        let vivo = json!({"lev": "S", "juzgado": {"aid": "a1", "n": 0}, "siguienteHasta": 1000});
        assert!(validar_declaracion(&m, &a, &json!("S"), &json!(1), Some(105.0), 500, &vivo, false).is_ok());
        assert!(validar_declaracion(&m, &a, &json!("S"), &json!(1), Some(105.0), 2000, &vivo, false).is_err());
        assert!(validar_declaracion(&m, &a, &json!("S"), &json!(1), Some(105.0), 2000, &vivo, true).is_ok());
        let en_tarima = json!({"lev": "S", "actual": {"aid": "a1", "n": 1}});
        assert!(validar_declaracion(&m, &a, &json!("S"), &json!(1), Some(105.0), 0, &en_tarima, false).is_err());
    }
}
