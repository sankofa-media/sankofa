# Griot, память кластера

Griot записывает историю спецификации каждого объекта в кластере и хранит её после того, как объект удалён. Можно прочитать объект или целый неймспейс таким, каким он был в любой момент, сравнить два момента и восстановить нужный. Griot — часть Sankofa, но работает в любом кластере и без музея; для этого есть отдельный чарт `charts/griot`.

## Что он записывает

- **Все ресурсы, которые отдаёт API.** Исключены только те, которые кластер выводит сам и которые создают много шума: Events, Endpoints, EndpointSlices, Leases и метрики. Новые CRD Griot находит раз в две минуты. Сузить набор можно параметрами `--namespaces`, `--exclude-namespaces` и `--exclude-resources`. Каждый ресурс Griot читает постранично, а затем следит за его изменениями. Копий объектов в памяти процесса он не держит, только хеш содержимого каждого, поэтому расход памяти зависит от числа объектов (около 1 КБ на каждый), а не от их размера.
- **Одну запись на каждое изменение.** В записи лежит полный нормализованный объект, сжатый с помощью zstd, без полей `status`, `managedFields` и `resourceVersion`. Рядом хранятся field manager последней записи, то есть программа, которая её сделала, время изменения и время, когда запись сделал Griot. Обновления, которые затрагивают только статус, Griot распознаёт по хешу содержимого и записей для них не создаёт.
- **Рождения, изменения и смерти.** После удаления остаётся запись с последним состоянием объекта. Если объект удалили, пока Griot не работал, это выяснится при следующем запуске: он сравнит первый полный список с памятью и отметит недостающие объекты как удалённые.
- **Но никогда не значения из Secret.** Поля `data` и `stringData`, а также аннотация `last-applied-configuration`, в которую `kubectl apply` записывает Secret целиком, вычищаются до сохранения. Через Griot эти значения только проходят, пока он разбирает событие. Поэтому восстановить Secret он не может: он сообщает об этом и пропускает такие объекты.
- **Чтение подчиняется RBAC.** Память доступна как API `history.sankofa.kuberoot.dev/v1alpha1` (`timelines`, `clustertimelines`), подключённый через API Aggregation Layer. Для каждого чтения Griot через SubjectAccessReview проверяет право `get` на исходный объект. Кто не может прочитать деплоймент, не прочитает и его историю.

## Команды

```bash
sankofa tell deployment/web                       # life story: born, changed (field manager, and user with audit), died
sankofa diff deployment/web --from 2h             # unified diff between two moments (--to defaults to now)
sankofa diff namespace/shop --from 2026-11-12T10:00:00Z --to 2026-11-12T11:00:00Z [--details]
                                                  # which objects were created / changed / deleted
sankofa fetch deployment/web --at 30m             # restore one object as it was
sankofa fetch namespace/shop --at 2h              # ordered manifests on stdout, report on stderr
sankofa fetch namespace/shop --at 2h --out-dir ./shop   # one file per object, numbered in creation order
sankofa fetch namespace/shop --at 2h --apply      # server-side dry run of everything, then apply
sankofa obituaries -A                             # recently deleted objects
kubectl get --raw '/apis/history.sankofa.kuberoot.dev/v1alpha1/namespaces/shop/timelines?at=2026-11-12T10:00:00Z'
```

Неймспейс восстанавливается по таким правилам:

- **Порядок.** Манифесты идут в том же порядке, в каком их устанавливает Helm: Namespace, квоты, ServiceAccount, ConfigMap, PVC, RBAC, Service, рабочие нагрузки, Ingress. Объекты собственных типов идут последними.
- **Что пропускается.** Объекты, которыми владеет контроллер (ReplicaSet, поды, задания CronJob и подобные), создаст сам контроллер. Пропускаются также Secret, потому что их значений в памяти нет, и то, что кластер создаёт сам: `kube-root-ca.crt`, ServiceAccount `default` и секреты с токенами.
- **Helm и GitOps.** Если объектом управляет Helm (`meta.helm.sh/*`), Argo CD (`argocd.argoproj.io/tracking-id` или `argocd.argoproj.io/instance`) или Flux (`kustomize.toolkit.fluxcd.io/*`, `helm.toolkit.fluxcd.io/*`), Griot советует восстановить его через владельца и пропускает. С параметром `--force` такие объекты тоже попадают в набор. Команда `fetch` для одного объекта без `--force` их не восстанавливает.
- **Поля, которые заполняет сервер, удаляются.** Это uid, resourceVersion, creationTimestamp, generation, ownerReferences, finalizers, status, внутренние адреса Service, том, привязанный к PVC, автоматически созданный селектор Job, список токенов ServiceAccount и аннотации с ревизией и привязкой.
- **Сначала пробный прогон.** С параметром `--apply` Griot сначала отправляет каждый манифест на сервер с `dryRun=All` и применяет их, только если все прошли. Если нет самого неймспейса, он создаётся первым: пока его нет, проверить объекты внутри него невозможно.
