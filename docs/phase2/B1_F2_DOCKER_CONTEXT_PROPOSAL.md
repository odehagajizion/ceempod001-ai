# Ceempod B1: F-2 Docker context isolation: investigation, proposed remediation and test plan

**Status: PROPOSAL ONLY. Nothing is implemented.** Approval is required before any code changes.
**Repository:** `C:/Users/Admin/Downloads/Ceempod Technologies Limited/Approved/ceempod-landing-phase0/ceempod-landing`, branch `phase-2/b1-database-tooling`, written on top of `5334fd1`. This document is the only file in its commit; no source or test file was changed.
**Trigger:** independent review of the pushed branch raised F-2: Docker context isolation in `scripts/db/cli-policy.mjs` and `scripts/db/run-supabase.mjs`.
**Date:** 2026-11-08.

**Investigation boundaries:** no Docker or WSL; no Supabase, database or hosted command. Evidence comes from three read-only sources:
1. the B1 source;
2. strings in the installed CLI 3.0.0 binary (`node_modules/@supabase/cli-windows-x64/bin/supabase.exe`);
3. a probe that calls only `prepareRun` and `buildChildEnv` (with `runVersion: false`) against temporary fixture folders.

---

## 1. How the engine is selected when `DOCKER_CONTEXT` and `DOCKER_HOST` are absent

### 1.1 Supabase CLI 3.0.0 (from the binary; code excerpts in Appendix A)

| Step | What the CLI does | Inputs it reads |
|---|---|---|
| Config folder (`Yin`) | `DOCKER_CONFIG` if non-empty, else `<homeDir>/.docker` | `DOCKER_CONFIG`; the home folder (on Windows normally `USERPROFILE`, on POSIX `HOME`; the CLI's exact source of `homeDir` is not visible) |
| Active context (`jio`) | `DOCKER_CONTEXT` if non-empty; else `currentContext` from `<config folder>/config.json`; else `"default"` | `config.json` |
| Context endpoint (`Fio`) | for a non-default context, reads `<config folder>/contexts/meta/<sha256(context name) hex>/meta.json` → `Endpoints.docker.Host` | context metadata files |
| Engine endpoint (`uqn`) | `DOCKER_HOST` if non-empty; else runs **`docker context inspect --format {{ .Endpoints.docker.Host }}`** (the `docker` executable, which reads its own config folder and contexts); else the default: `npipe:////./pipe/docker_engine` (Windows) or `unix:///var/run/docker.sock` | `DOCKER_HOST`; the `docker` CLI's config |
| Service hostname (`U_`) | `SUPABASE_SERVICES_HOSTNAME` (refused by the wrapper as `SUPABASE_*`); else, **if the active context endpoint is `tcp://<host>`, that remote host**; else `127.0.0.1` | context metadata |
| Runtime (`sKe`) | tries `docker`; if missing, falls back to **`podman`** ("docker: command not found (podman also not found)") | `PATH` |
| Podman target (`resolvePodmanTarget`) | `CONTAINER_HOST` → `--url`; else `CONTAINER_CONNECTION` → `--connection`; else Podman's default connection; when that connection is remote, it runs `podman system connection list` | `CONTAINER_HOST`, `CONTAINER_CONNECTION`; Podman's connection configuration (under the user config folder: `APPDATA` or `XDG_CONFIG_HOME`/`~/.config`) |

### 1.2 The Docker CLI itself (documented Docker behaviour; not observed here, because Docker is not installed)
The `docker` executable resolves its endpoint in this order:
1. the `--context` or `--host` flags;
2. `DOCKER_HOST`;
3. `DOCKER_CONTEXT`;
4. `currentContext` in `<DOCKER_CONFIG or ~/.docker>/config.json`;
5. the `default` context (the local socket or named pipe).

A context can point at `tcp://` (optionally with TLS material in `contexts/tls/`) or `ssh://` (Docker runs `ssh` to the remote host). The same `config.json` can also name credential helpers (`credsStore`, `credHelpers`), which Docker runs as `docker-credential-<name>` executables, plus CLI plugin folders and proxy settings that it injects into containers.

**Conclusion:** with `DOCKER_CONTEXT` and `DOCKER_HOST` absent, **the engine is chosen by files in the user's Docker config folder**: `DOCKER_CONFIG` if set, otherwise the home folder's `.docker`. If `docker` is missing, the choice moves to Podman's connection configuration. None of these is checked by the current policy.

---

## 2. Effect of the variables the wrapper forwards

Current `CHILD_ENV_ALLOWLIST` (§3.1 of the review package) forwards `DOCKER_HOST` (local sockets only; others are refused), `DOCKER_CONFIG`, `DOCKER_CERT_PATH`, `DOCKER_TLS_VERIFY`, and all home and config folders (`HOME`, `USERPROFILE`, `HOMEDRIVE`, `HOMEPATH`, `APPDATA`, `LOCALAPPDATA`, `XDG_*`). `dangerousEnvNames` refuses only a non-local `DOCKER_HOST` and any `DOCKER_CONTEXT`.

| Variable | Effect on engine selection | Assessment |
|---|---|---|
| `DOCKER_CONFIG` | Moves the config folder to any path: its `currentContext` and context metadata choose the engine, including `tcp://` or `ssh://` remote engines. It also selects credential helpers, plugins and proxies. | **High.** Directly selects a remote engine. Should be refused, not forwarded. |
| `HOME` / `USERPROFILE` | Without `DOCKER_CONFIG`, they locate `.docker/config.json`, giving the same effect | **High**, but they cannot simply be removed: the CLI and `docker` need a home folder. The fix is to inspect the active context, or to pin the endpoint (§4). |
| `DOCKER_CERT_PATH`, `DOCKER_TLS_VERIFY` (and `DOCKER_TLS`) | TLS material and verification for a `tcp://` `DOCKER_HOST`. A non-local `DOCKER_HOST` is already refused, so today they only matter if some other path selects a TCP endpoint. They have no legitimate use with a local socket. | **Low on their own**, but they signal a remote-engine setup and support one. Refuse them. |
| `APPDATA`, `XDG_CONFIG_HOME` (and `HOME`) | Locate Podman's connection configuration, which can name a remote default connection | **Medium** (only if `docker` is absent and `podman` is present). Cannot be removed; needs inspection or a Docker-only rule. |
| `CONTAINER_HOST`, `CONTAINER_CONNECTION` | Select a Podman remote target directly | Currently **stripped** (not in the allowlist), so they have no effect on the child. But this is silent stripping, which Decision 2 forbids. Refuse them. |

---

## 3. Can `db:start`, `db:stop` and `db:status` reach a remote engine?

**Yes, by the policy's own logic** (probe results below). The wrapper validates arguments, environment names, link state and the CLI version. It never checks which engine the CLI will select.
- **`db:start`** would pull images and create and start containers on the selected engine. It sends the local stack's configuration there, including the JWT secret and keys, as container settings. With a `tcp://` context, the CLI also sets the **service hostname to the remote host**.
- **`db:stop`** would stop or remove the `supabase_*_ceempod-local` containers on that engine.
- **`db:status`** would read container state from that engine. The wrapper's status allowlist would then withhold any non-local URLs (they would show as `[withheld: unexpected value]`), but the engine would still have been contacted.
- **`db:lint`** probably acts through the stack (not verified).

**Probe of the current policy** (this session; `prepareRun(…, runVersion:false)` against temporary fixtures; no CLI or Docker execution). Full output is in Appendix B.

| Scenario | `start` / `stop` / `status` | What reaches the CLI |
|---|---|---|
| `DOCKER_CONFIG` → `config.json` `currentContext: remote-prod`, meta endpoint `tcp://203.0.113.10:2376` | **ALLOWED** | `DOCKER_CONFIG` |
| `HOME`/`USERPROFILE` → `.docker/config.json` `currentContext: remote-ssh`, endpoint `ssh://deploy@203.0.113.11` | **ALLOWED** | `HOME`, `USERPROFILE` |
| `DOCKER_CERT_PATH` + `DOCKER_TLS_VERIFY` | **ALLOWED** | both forwarded |
| `CONTAINER_HOST` / `CONTAINER_CONNECTION` | **ALLOWED** (silently stripped) | – |
| `APPDATA` / `XDG_CONFIG_HOME` (Podman config) | **ALLOWED** | both forwarded |
| control: `DOCKER_HOST=tcp://…` | refused | – |
| control: `DOCKER_CONTEXT=remote-prod` | refused | – |

`dangerousEnvNames` flags none of `DOCKER_CONFIG`, `DOCKER_CERT_PATH`, `DOCKER_TLS_VERIFY`, `CONTAINER_HOST` or `CONTAINER_CONNECTION`.

**This machine today:** no `docker` or `podman` on `PATH`, no `~/.docker` folder, and no `DOCKER_*` or `CONTAINER_*` variables set. So it is not exploitable here now, but it would be on any machine where the developer's default context is remote.

---

## 4. Proposed remediation

### Phase 1: implement now, without Docker (requires approval)

**P1. Disable every command that touches the container engine until positive local-engine verification exists.**
- In `cli-policy.mjs`, `start`, `stop`, `status` and `db lint` become `active: false`, with the reason **"requires positive local Docker engine verification (finding F-2)"**. This is the same mechanism as Decision 4: they are refused before any binary inspection, and a reviewed code change is needed to re-enable them.
- The npm scripts `db:start`, `db:stop`, `db:status` and `db:lint` stay, but are refused with that message (exit 1).
- **Still enabled:**
  - `migration new`: it writes a local file and is not expected to touch the engine, though that is not verified (see §6 and decision D-1);
  - `--version` and `--help`: they are answered by the wrapper, and the only binary execution is the `--version` verification.

**P2. Refuse (Decision 2: refuse, not strip) these engine-redirecting variables, and stop forwarding them:**
- **Add to `dangerousEnvNames`:** `DOCKER_CONFIG`, `DOCKER_CERT_PATH`, `DOCKER_TLS_VERIFY`, `DOCKER_TLS`, `CONTAINER_HOST`, `CONTAINER_CONNECTION`, `CONTAINERS_CONF`, `CONTAINERS_CONF_OVERRIDE`. Each is refused when present, even if empty, and matched case-insensitively. Only names are reported.
- **Remove from `CHILD_ENV_ALLOWLIST`:** `DOCKER_CONFIG`, `DOCKER_CERT_PATH`, `DOCKER_TLS_VERIFY`.
- **Unchanged:** `DOCKER_HOST` stays allowed only for a local `npipe:`/`unix:` path; `DOCKER_CONTEXT` stays refused.

**P3. Add a read-only active-context inspection as an engine pre-flight (defence in depth for when P1 is lifted).** A new pure function, `inspectEngineContext(env, { platform, homeDir })` in `cli-policy.mjs`, mirrors the CLI's own resolution (§1.1):
- **Config folder:** `DOCKER_CONFIG` (refused by P2 anyway), else `<homeDir>/.docker`. `homeDir` is `USERPROFILE` on Windows, `HOME` on POSIX, with the platform injectable for tests.
- **`config.json`:** read it only if it is a regular file of at most 1 MiB.
  - Missing file, or no `currentContext` (or `"default"`): the result is the default local endpoint.
  - Malformed JSON, a non-object, or `currentContext` not a string: **refuse**. The CLI would silently fall back to default; the wrapper fails closed instead.
- **Context endpoint:** for any other context name, read `contexts/meta/<sha256(name)>/meta.json` (a regular file, at most 1 MiB) and take `Endpoints.docker.Host`.
  - A missing or malformed file, or a missing host: **refuse** (unknown).
  - An endpoint matching the existing `LOCAL_DOCKER_HOST` (`npipe:////./pipe/<name>` or `unix:///<path>`): **local**.
  - Anything else (`tcp://` including `tcp://127.0.0.1`, `ssh://`, `http(s)://`, `fd://` and other schemes): **refuse**.
- **Podman:** if Podman connection configuration exists under the user config folder (`containers/podman-connections.json`, or `containers/containers.conf` with an `[engine]` service destination), **refuse** with "Podman connection configuration found; Podman targets are not supported until reviewed".
- **Output:** refusal messages name only the category, never the context name, host, path or file content. For example: "the active Docker context is not a local socket (scheme ssh)".
- **Placement:** `prepareRun` runs it for engine commands, after the environment check and before binary verification. In Phase 1 the commands are already inactive, so the function is exercised directly by tests and becomes the gate when P1 is lifted.

**P4. Documentation:**
- update the comments in `cli-policy.mjs` and `run-supabase.mjs`;
- update the findings register entry for F-2 to "mitigated by disabling; positive verification pending";
- add a short F-2 remediation report.

### Phase 2: re-enable engine commands (only after Docker is installed, separate approval)
Re-enabling requires all of the following, each in a reviewed change:
1. **Pin the endpoint in the child.** Set `DOCKER_HOST` explicitly to a verified local endpoint: the platform default, or an allowed local socket from the parent. Per `uqn` and Docker's precedence, this overrides `docker context inspect` and `currentContext`.
2. **Isolate the config.** Point `DOCKER_CONFIG` in the child at a wrapper-owned, freshly created folder with an empty `config.json`. That removes contexts, credential helpers, plugins and proxies. Whether image pulls still work without the user's config needs to be checked (the images are public).
3. **Positive verification of the endpoint.** The named pipe or Unix socket must exist and be a pipe or socket. Then a read-only `docker version`/`docker info`, run through the pinned environment, must succeed and report a local engine (for example Docker Desktop's `OperatingSystem`/`Name`). The exact checks can only be designed once Docker exists.
4. **Docker-only runtime:** refuse to run if `docker` is missing and `podman` would be used, until Podman is reviewed separately.
5. **Observe CLI 3.0.0 behaviour** with these settings and record the evidence:
   - the endpoint used;
   - that `docker context inspect` is not consulted when `DOCKER_HOST` is set;
   - the service hostname;
   - that `migration new` makes no engine call.
6. **Adjust the allowlist** for what is legitimately needed, then flip `active: true` per command, starting with `status`, which is read-only.

---

## 5. Test plan (Phase 1)

All tests are file-system fixtures in temporary folders. No Docker, no Supabase command, and no binary execution beyond the existing `--version` test. Every refusal test also checks that no fixture value (paths, host names, context names, markers) appears in the reason or in CLI output.

| # | Area | Test |
|---|---|---|
| T1 | Policy | `start`, `stop`, `status` and `db lint` (with and without each allowed flag) are refused as "not enabled … F-2". `migration new <name>`, `--version` and `--help` are still accepted. |
| T2 | npm scripts | `db:start`, `db:stop`, `db:status` and `db:lint` validate as **refused (inactive)**; `db:migration:new` validates. The existing "every script validates" test changes to state this split explicitly. |
| T3 | Env refusal | Each of `DOCKER_CONFIG`, `DOCKER_CERT_PATH`, `DOCKER_TLS_VERIFY`, `DOCKER_TLS`, `CONTAINER_HOST`, `CONTAINER_CONNECTION`, `CONTAINERS_CONF` and `CONTAINERS_CONF_OVERRIDE` is refused by name, also in lower case and when empty. The marker value (for example `C:\LEAK_MARKER_DOCKERCFG`) never appears. |
| T4 | Child env | `buildChildEnv` never returns those names, whatever the parent contains. Existing allowlist tests are unchanged otherwise. |
| T5a | Context: `DOCKER_CONFIG` folder | `config.json` `currentContext: "remote-prod"` + meta endpoint `tcp://203.0.113.10:2376` → refused (by T3, and by `inspectEngineContext` when called directly) |
| T5b | Context: home folder | `<home>/.docker/config.json` with `currentContext: "remote-ssh"` + `ssh://deploy@203.0.113.11` → refused as "not a local socket (scheme ssh)", for `platform: win32` (`USERPROFILE`) and `linux` (`HOME`) |
| T5c | Context: TCP to loopback | `tcp://127.0.0.1:2375` → refused (TCP is not accepted as local) |
| T5d | Context: local named pipe | `desktop-linux` → `npipe:////./pipe/dockerDesktopLinuxEngine` → accepted as local |
| T5e | Context: local Unix socket | `unix:///home/u/.docker/run/docker.sock` → accepted |
| T5f | Context: default | no `config.json`; `{}`; `currentContext: "default"` → accepted (default endpoint) |
| T5g | Context: missing metadata | `currentContext: "ghost"` with no meta folder → refused (unknown) |
| T5h | Malformed | invalid `config.json` JSON; non-object; `currentContext` a number; invalid `meta.json`; meta without `Endpoints.docker.Host` → each refused |
| T5i | Size and type | `config.json` > 1 MiB; `config.json` a folder; `meta.json` a folder → refused without reading the content |
| T5j | Hostile names | context names `../../etc`, very long names and names with NUL resolve only through the SHA-256 folder name, so there is no path traversal; refused when there is no metadata |
| T5k | Endpoint schemes | `http://`, `https://`, `fd://`, `ssh://`, `npipe://evil/pipe/x` (a remote pipe host), `unix://relative` → each refused |
| T5l | Podman config | `<APPDATA or XDG_CONFIG_HOME>/containers/podman-connections.json` present, or `containers.conf` with an `[engine]` service destination → refused, by category only |
| T6 | Ordering | `prepareRun` for an engine command refuses **before** `verifyCli`. Proved with a temporary root that has no CLI installed: the refusal reason is F-2, not "CLI not installed". |
| T7 | End to end | `node scripts/db/run-supabase.mjs start` with `USERPROFILE`/`HOME` pointing at a remote-context fixture → exit 1, fixed message, no fixture value printed. Same with `DOCKER_CONFIG` → exit 1, names the variable only. |
| T8 | Regression | Full B1 suite: guards, rules, unit, typecheck, lint, formatting, hosted scan, build, page, app, visual and audit. Expected changes are limited to T1/T2. |

---

## 6. What cannot be verified without Docker installed
1. **Whether every engine operation honours `DOCKER_HOST` and contexts the same way.** CLI 3.0.0 runs the `docker` executable for at least `docker context inspect`, and contains an engine class (`supabase/cli/LocalDockerEngine`, "api-version" strings) that may also talk to the API socket directly.
2. **The exact source of the CLI's `homeDir`** (`USERPROFILE` vs `HOME` vs `HOMEDRIVE`+`HOMEPATH` on Windows).
3. **Docker Desktop on this machine:** its context name (`desktop-linux` or `default`), its named pipe (`docker_engine` vs `dockerDesktopLinuxEngine`), and whether a pinned `DOCKER_HOST` works with it.
4. **That `DOCKER_HOST` overrides `currentContext`** in the installed `docker` version, and whether `docker` warns about the override.
5. **Podman selection** when both `docker` and `podman` exist, and Podman machine connections (local VMs are reached over SSH and are flagged "remote" by Podman).
6. **Whether a local socket is itself forwarded to a remote engine** (for example SSH socket forwarding). This cannot be detected from the endpoint string by design; Phase 2's `docker info` check reduces but does not remove the risk.
7. **That `migration new` and `db lint` make, or do not make, engine calls.**
8. **Whether image pulls work with an empty, isolated `DOCKER_CONFIG`.**

---

## 7. Decisions for the reviewer
- **D-1:** keep `migration new` enabled in Phase 1 (proposed: yes; it writes a local file only, unverified) or disable it too?
- **D-2:** treat `tcp://127.0.0.1` / `tcp://localhost` engines as remote (proposed: yes, refuse; a TCP-exposed daemon is outside the supported setup)?
- **D-3:** refuse when any Podman connection configuration exists (proposed: yes, until Podman is reviewed), or only when `docker` is absent?
- **D-4:** should P3 also refuse when `config.json` names credential helpers, plugin folders or proxies? Proposed: not in Phase 1, since they don't select the endpoint; Phase 2's isolated `DOCKER_CONFIG` removes them.

**Blocking status (if approved and implemented):** F-2 would move from "open" to "mitigated by disabling engine commands". The engine commands would stay disabled until Phase 2 verification is approved and done. That does not change the existing blockers for `db reset`, `test db` and `gen types` (F-2, F-6), or for the seed and test scripts (F-4, F-10).

---

## Appendix A: CLI 3.0.0 binary excerpts (read-only `grep -a`; code, no values)

```text
===== currentContext
???F?"?localhost,??????????,[::1]??????~???currentContext??????????Host?????i??Endpoints????????7[?supabase/stack/StackApi?????S???ContainerRuntimeNotFoundError???????????images??????????prune????????
|??Docker/?????H???api-version?????????State???????????LocalDbRunningError??????u??supabase/cli/LocalDockerEngine????
jio=()=>w(function*(){let e=yield*oKe("DOCKER_CONTEXT");if(pe(e)&&e.value.length>0)return e.value;let n=yield*Ve,r=yield*je,a=yield*Yin(),i=r.join(a,"config.json"),u=yield*n.readFileString(i).pipe(xo)
;if(pe(u)){let s=yield*$io(u.value);if(pe(s)){let l=s.value.currentContext;if(l!==void 0&&l.length>0)return l}}return rKe}),Fio=(e)=>{if(e===rKe)return B(le());return w(function*(){let n=yield*Ve,r=yi
eld*je,a=yield*Yo,i=yield*Yin(),u=yield*a.digest("SHA-256",new TextEncoder().encode(e)).pipe(xo);if(dt(u))return le();let s=Array.from
===== docker context
ocker",argCount:n.length},(s)=>e.spawn(kc("docker",n,S0({stdin:"ignore",stdout:"pipe",stderr:"ignore"},s)))).pipe(O(()=>"failed to spawn docker")),[a,i]=yield*Nr([r.exitCode.pipe(oe(Number)),J1o(r.std
out)],{concurrency:"unbounded"}).pipe(O(()=>"failed to read docker context inspect output"));if(a!==0)return yield*ae("docker context inspect exited non-zero");let u=i.trim();if(u.length===0)return yi
eld*ae("docker context inspect returned an empty host");return u}))}function uqn(e,n=_h(),r="win32"){let a=n.DOCKER_HOST;if(a!==void 0
===== DOCKER_CONTEXT
e???&???m???Functions.resolveEdgeRuntimeVersionPin???????3)?FunctionsDocker.ensureNetwork???????w0??FunctionsDocker.ensureVolume????????FunctionsDocker.isRunning????????/??FunctionsDocker.resolveImage
????Z???DOCKER_TLS_VERIFY????????^??DOCKER_CERT_PATH?????"+?DOCKER_CONTEXT???????1z?DOCKER_API_VERSION??????????DOCKER_CONFIG???
=()=>w(function*(){let e=yield*Yn,n=yield*je,r=yield*oKe("DOCKER_CONFIG");return Bn(r.pipe(Es((a)=>a.length>0)),()=>n.join(e.homeDir,".docker"))}),Rio,Dio,$io=(e)=>zi(Sr(Rio))(e).pipe(xo),Nio=(e)=>zi(
Sr(Dio))(e).pipe(xo),jio=()=>w(function*(){let e=yield*oKe("DOCKER_CONTEXT");if(pe(e)&&e.value.length>0)return e.value;let n=yield*Ve,r=yield*je,a=yield*Yin(),i=r.join(a,"config.json"),u=yield*n.readF
ileString(i).pipe(xo);if(pe(u)){let s=yield*$io(u.value);if(pe(s)){let l=s.value.currentContext;if(l!==void 0&&l.length>0)return l}}re
===== CONTAINER_HOST
}),unr,vvt,wvt,pnr,Ivt;var Zb=E(()=>{IK();M();As();jDe();ww();yv=class yv extends W("ContainerError"){};Lvt=class Lvt extends W("ContainerLaunchError"){};yvt=bse.pipe(O((e)=>Cc("config",e))),rnr=V("Co
ntainer.resolvePodmanTarget")(function*(e){let n=yield*VDe("CONTAINER_HOST"),r=yield*VDe("CONTAINER_CONNECTION"),a=pe(n)?["--url",n.value]:pe(r)?["--connection",r.value]:void 0,i=a===void 0?yield*gvt(
e,[]):void 0,u=a??[];if(i?.remote===!0){let t=(yield*yB(e,"podman",["system","connection","list","--format","{{.Name}}|{{.Default}}"])
===== podman also not found
function qio(e,n){let r=e.split(".").map((i)=>Number.parseInt(i,10)),a=n.split(".").map((i)=>Number.parseInt(i,10));for(let i=0;i<Math.max(r.length,a.length);i++){let u=r[i]??0,s=a[i]??0;if(u!==s)retu
rn u>s}return!0}var tHe=8,Ij,LY="docker: command not found (podman also not found) \u2014 install Docker Desktop or Podman and ensure it is on PATH",sKe=(e,n,r)=>eHe(e,vY,n,r).pipe(oe((a)=>({handle:a,
runtime:vY})),At(()=>eHe(e,Zge,n,r).pipe(oe((a)=>({handle:a,runtime:Zge})),O(()=>new Ij({message:LY}))))),vY="docker",Zge="podman",Uio,ean,na
===== docker_engine
???Lo??search_path?????????ALTER ROLE ???????9? SET ????????*i?\.(\d+)(?:Z|[+-]\d{2}:?\d{2})?$??????.??\.\d{3}Z$????????l??file:///????????%????????FF?%25?????????pathname?????f??secret_jwt_template??
???pN??serviceRole?????Eg??declared????G???npipe:////./pipe/docker_engine??????VS??unix:///var/run/docker.sock?????n???reading "???`???(.,?"? ?t?h?r?e?w? ??  ?f?r?o?m?C?o?n?f?i?g?D?o?c?u?m?e?n?t?'?s? 
?{? ?c?o?n?f?i?g?,? ?d?o?c?u?m?e?n?t? ?}? ?p?a?i?r? ?m?u?s?t? ?b?e? ?p?l?a?i?n? ?d?a?t?a?,? ?n?o?t? ?a?c?c?e?s?s?o?r?-?b?a?c?k?e?d???
bles),vaultNames:be},migrationsEnabled:o.db.migrations.enabled,schemaPaths:ce.value,schemaPathPatterns:ce.unnormalized??ce.value,seed:{enabled:fe,sqlPaths:Ie},vault:ke,appliedRemote:Lt(l.appliedRemote
)}})});function Xge(e){return e==="win32"?"npipe:////./pipe/docker_engine":"unix:///var/run/docker.sock"}function Qge(e=_h()){let n=(e.no_proxy?.length??0)>0?"no_proxy":"NO_PROXY",r=e[n];e[n]=r?`${r},
${Xin}`:Xin}var Qin="127.0.0.1",Xin,rKe="default",oKe=(e)=>xi(fi(e)),Yin=()=>w(function*(){let e=yield*Yn,n=yield*je,r=yield*oKe("DOC
```

```text
===== uqn (DOCKER_HOST precedence)
function uqn(e,n=_h(),r="win32"){let a=n.DOCKER_HOST;if(a!==void 0&&a.length>0)return B(a);return z1o(e).pipe(It(()=>Xge(r)))}function Q1o(e,n,r={}){let a=r.slim?XBn(`http://${n}:4000/health`):`wget -
-no-verbose --tries=1 -T 2 --spider http://${n}:4000/health`;return`mkdir -p /etc/vector
===== Fio (context meta reader)
Fio=(e)=>{if(e===rKe)return B(le());return w(function*(){let n=yield*Ve,r=yield*je,a=yield*Yo,i=yield*Yin(),u=yield*a.digest("SHA-256",new TextEncoder().encode(e)).pipe(xo);if(dt(u))return le();let s=
Array.from(u.value,(p)=>p.toString(16).padStart(2,"0")).join(""),l=r.join(i,"contexts","meta",s,"meta.json"),t=yield*n.readFileString(l).pipe(xo);if(dt(t))return le();let o=yield*Nio(t.value);if(dt(o)
)return le();let c=o.value.Endpoints?.docker?.Host;return c===void 0||c.length===0?le():Ne(c)})},Mio=(e)=>zt({try:()=>new URL(e),catch:()=>{return}}).pipe(xo,oe(lA((n)=>n.protocol==="tcp:"&&n.hostname
.length>0?Ne(n.hostname.startsWith("[")&&n.hostname.endsWith("]")?n.hostname.slice(1,-1):n.hostname):le()))),iKe,U_=(e)=>w(function*(){let{SUPABASE_SERVICES_HOSTNAME:n}=yield*e.envValues(["SUPABASE_SE
RVICES_HOSTNAME"]);if(n!==void 0)return n;let r=yield*iKe();if(pe(r)){let a=yield*Mio(r.value);if(pe(a))return a.value}return Qin});var M0=E(()=>{M();Oi();Wg();Xin=`localhost,${Qin},[::1]`,Rio=C({curr
entContext:H(m)}),Dio=C({Endpoints:H(C({docker:H(C({Host:H(m)}))}))});iKe=re(function*(){let e=yield*Yn,n=yield*oKe("DOCK
===== docker context inspect call site
${s}`;break}case"npipe":{a.DOCKER_HOST=`http://${aqn}:${sqn}`;break}case"unix":{let s=cqn(Xge(n));if(K1o(r.host))i.push(`${s.host}:${s.host}:ro`);else i.push(`${r.host}:${s.host}:ro`),u.push("label:di
sable");break}}return{env:a,binds:i,securityOpt:u,isNpipe:r.scheme==="npipe"}}function J1o(e){return Wt(()=>{let n=new TextDecoder;return xS(e,()=>"",(r,a)=>r+n.decode(a,{stream:!0})).pipe(oe((r)=>r+n
.decode()))})}function z1o(e){return Ft(w(function*(){let n=["context","inspect","--format","{{ .Endpoints.docker.Host }}"],r=yield*hP("Vector.inspectDockerContext",{executable:"docker",argCount:n.len
gth},(s)=>e.spawn(kc("docker",n,S0({stdin:"ignore",stdout:"pipe",stderr:"ignore"},s)))).pipe(O(()=>"failed to spawn docker")),[a,i]=yield*Nr
===== podman remote target
Container.resolvePodmanTarget???????????Container.resolveEngineTarget???????{???^(?:\d{1,3}\.){3}\d{1,3}$???????????host.containers.internal?????zS?Container.removeContainerById?????????r?Container.li
stStackContainers????????P??Container.removeStackContainers???????$?Container.listStackLabels???????????HostIp??????????HostPort?????2??Ports????????.K?prerequisites??????? ?h?directDependents?????Sl?
transitiveDependents????P???prerequisiteClosure???????N?traffic?
```

## Appendix B: probe output (current policy)

```text
ALLOWED  | start  | DOCKER_CONFIG -> config with currentContext remote-prod (tcp://203.0.113.10:2376) | forwarded to CLI: DOCKER_CONFIG
ALLOWED  | stop   | DOCKER_CONFIG -> config with currentContext remote-prod (tcp://203.0.113.10:2376) | forwarded to CLI: DOCKER_CONFIG
ALLOWED  | status | DOCKER_CONFIG -> config with currentContext remote-prod (tcp://203.0.113.10:2376) | forwarded to CLI: DOCKER_CONFIG
ALLOWED  | start  | HOME/USERPROFILE -> .docker/config.json with currentContext remote-ssh (ssh://deploy@...) | forwarded to CLI: HOME, USERPROFILE
ALLOWED  | stop   | HOME/USERPROFILE -> .docker/config.json with currentContext remote-ssh (ssh://deploy@...) | forwarded to CLI: HOME, USERPROFILE
ALLOWED  | status | HOME/USERPROFILE -> .docker/config.json with currentContext remote-ssh (ssh://deploy@...) | forwarded to CLI: HOME, USERPROFILE
ALLOWED  | start  | DOCKER_CERT_PATH + DOCKER_TLS_VERIFY set | forwarded to CLI: DOCKER_CERT_PATH, DOCKER_TLS_VERIFY
ALLOWED  | stop   | DOCKER_CERT_PATH + DOCKER_TLS_VERIFY set | forwarded to CLI: DOCKER_CERT_PATH, DOCKER_TLS_VERIFY
ALLOWED  | status | DOCKER_CERT_PATH + DOCKER_TLS_VERIFY set | forwarded to CLI: DOCKER_CERT_PATH, DOCKER_TLS_VERIFY
ALLOWED  | start  | CONTAINER_HOST (podman remote URL) | forwarded to CLI: -
ALLOWED  | stop   | CONTAINER_HOST (podman remote URL) | forwarded to CLI: -
ALLOWED  | status | CONTAINER_HOST (podman remote URL) | forwarded to CLI: -
ALLOWED  | start  | CONTAINER_CONNECTION (podman named connection) | forwarded to CLI: -
ALLOWED  | stop   | CONTAINER_CONNECTION (podman named connection) | forwarded to CLI: -
ALLOWED  | status | CONTAINER_CONNECTION (podman named connection) | forwarded to CLI: -
ALLOWED  | start  | XDG_CONFIG_HOME / APPDATA (podman containers.conf location) | forwarded to CLI: APPDATA, XDG_CONFIG_HOME
ALLOWED  | stop   | XDG_CONFIG_HOME / APPDATA (podman containers.conf location) | forwarded to CLI: APPDATA, XDG_CONFIG_HOME
ALLOWED  | status | XDG_CONFIG_HOME / APPDATA (podman containers.conf location) | forwarded to CLI: APPDATA, XDG_CONFIG_HOME
refused  | start  | control: DOCKER_HOST=tcp://203.0.113.10:2376 (already refused) | refusing: environment variables that could redirect or authenticate the CLI are set: DOCKE
refused  | stop   | control: DOCKER_HOST=tcp://203.0.113.10:2376 (already refused) | refusing: environment variables that could redirect or authenticate the CLI are set: DOCKE
refused  | status | control: DOCKER_HOST=tcp://203.0.113.10:2376 (already refused) | refusing: environment variables that could redirect or authenticate the CLI are set: DOCKE
refused  | start  | control: DOCKER_CONTEXT=remote-prod (already refused) | refusing: environment variables that could redirect or authenticate the CLI are set: DOCKE
refused  | stop   | control: DOCKER_CONTEXT=remote-prod (already refused) | refusing: environment variables that could redirect or authenticate the CLI are set: DOCKE
refused  | status | control: DOCKER_CONTEXT=remote-prod (already refused) | refusing: environment variables that could redirect or authenticate the CLI are set: DOCKE

buildChildEnv forwards (from a parent that sets all of them):
APPDATA, DOCKER_CERT_PATH, DOCKER_CONFIG, DOCKER_TLS_VERIFY, DO_NOT_TRACK, HOME, SUPABASE_TELEMETRY_DISABLED, USERPROFILE, XDG_CONFIG_HOME
dangerousEnvNames flags: []
```
