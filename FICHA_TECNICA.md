# Ficha Técnica — Sistema Corporativo `CDP-2027`

**Institución:** Corporación Municipal de Desarrollo Social de Antofagasta (CMDS)  
**Marco Normativo:** Instructivo Contraloría General de la República **N° IN4 / 2026** (vigente desde 1° de marzo de 2026)  
**Versión:** `1.0.0`  
**Puerto por defecto:** `3010` (`http://localhost:3010`)

---

## 1. Stack Tecnológico (Estándar Corporativo CMDS)

- **Frontend (`frontend/`):** React 19, TypeScript, Vite, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, Axios, Recharts, Lucide React, XLSX. Compilado estático en `backend/public/`.
- **Backend (`backend/`):** Node.js v22+, Express 5, `pg` (PostgreSQL 18.6 con auto-aprovisionamiento DDL + respaldo local `backend/data/store.json`), `bcryptjs`, `jsonwebtoken`, `multer`, `xlsx`, `pdfkit`, `qrcode`.
- **Identidad Visual:** Layout corporativo CMDS (`#016098`, `#39BABD`, `#EB567F`, logo institucional `/logo.png`).

---

## 2. Cumplimiento Normativo CGR N° IN4 / 2026

1. **Correlativo anual estricto** (reiniciado el 1° de enero de cada ejercicio presupuestario, no reutilizable ante anulaciones).
2. **Formato A — Anexo Único (Subtítulos 22, 24 y 33):** Incluye Entidad, ID Codificador del Estado (`codificador.digital.gob.cl`), Fecha de emisión, Imputación presupuestaria precisa, Año, Monto total presupuestado (incluyendo modificaciones), Comprometido a la fecha, Comprometido por el acto, Saldo final, Información adicional y Firma física o electrónica avanzada con calidad jurídica del funcionario.
3. **Formato B — Anexo Único (Subtítulo 31 — Iniciativas de Inversión):** Incluye Nombre, Código BIP o INI, Imputación presupuestaria, Año, Monto máximo para el presente año y Monto máximo de compromisos futuros por anualidad (Art. 19 bis DL 1.263).
4. **Verificación electrónica QR:** Cada PDF incluye código QR y folio de verificación pública (`/verificar/:codigo`).

---

## 3. Cuentas Iniciales Preconfiguradas

> **Contraseña inicial común (cumple política segura CMDS):** `CmdsCdp#2027!`

| Usuario | Correo | Rol | Permisos Principales |
| :--- | :--- | :--- | :--- |
| `admin` | `rhormazabal@cmds.cl` | `ADMIN_SISTEMA` | Control total, mantenedores, usuarios, emisión directa, anulación |
| `daf` | `daf@cmds.cl` | `DAF` | Aprobación final, emisión oficial de correlativo, emisión directa, anulación |
| `presupuesto` | `presupuesto@cmds.cl` | `PRESUPUESTO` | Carga/modificación de presupuesto, visación etapa 1, mantenedores |
| `funcionario` | `funcionario@cmds.cl` | `SOLICITANTE` | Solicitud de CDP con reserva de saldo, adjuntos, descarga PDF emitido |
| `auditor` | `auditor@cmds.cl` | `VISUALIZADOR` | Solo lectura de Dashboard, Bandeja, Kardex, reportes Excel y PDFs |

---

## 4. Arranque Local

```powershell
# Compilar frontend en backend/public
npm run build

# Iniciar servidor unificado en http://localhost:3010
npm start
```
