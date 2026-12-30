# Установка Sankofa

[Что такое Sankofa](README.ru.md)

Sankofa — музей, а ещё она даёт кластеру Kubernetes память. Музей и память можно установить по отдельности.

## Что вы получите

| Приложение | Что оно даёт | Cozystack | Любой Kubernetes | Свой компьютер |
|---|---|---|---|---|
| Sankofa | Музей на английском и русском языках по вашему собственному адресу: атлас, таймлайн, все карточки и большие истории | да | да | с [kind](https://kind.sigs.k8s.io) |
| Sankofa Griot | Память кластера: каждый объект, в том числе удалённый, таким, каким он был в любой момент; изменения можно сравнивать, а объекты восстанавливать | да, в кластере, который создан приложением Kubernetes из состава Cozystack | да | с kind |
| Sankofa Handbook | Эта документация в виде сайта | да | да | с kind |
| Все аддоны | Griot, а вместе с ним Kgotla, Полиритм, Credits, карточки словаря и квесты в самом кластере | нет: они меняют ответы API кластера, поэтому их вручную устанавливает тот, кто за кластер отвечает | да, из манифестов | с kind |
| `sankofa` | Команда, которая всё это читает | | | Linux и macOS |

Откуда взялись эти названия, рассказывает [README](README.ru.md#что-получает-кластер).

### Чем ваш музей отличается от sankofa.black

В вашем музее нет шести файлов, которые sankofa.black показывает только как цитаты: право цитировать произведение не даёт права передавать его дальше. В истории песни «Angel» есть сцена, которая раскладывает песню на четыре дорожки; у вас вместо дорожек целиком звучит запись с YouTube, а вместо конверта альбома «Mezzanine» показана таблица с жуками 1884 года. История альбома «Forever Changes» открывается рисунком, а не обложкой.

Ещё для трёх вещей нужны службы, которых здесь нет. Это слова и удары пульса, которые читатели оставляют в конце «Angel», живое сердцебиение кластера в комнате для прослушивания (вместо него играет записанное) и форма обратной связи, которая ведёт на GitHub. «История организованной ненависти» — отдельный сайт, и в списке историй её нет. На картинках, которые мессенджеры показывают рядом со ссылкой, написано sankofa.black.

Видео и часть записей загружаются с YouTube, из Apple Music и Библиотеки Конгресса. Всё остальное отдаёт ваш кластер.

## В Cozystack

### Что понадобится

- Cozystack 1.7.1 или новее. Это первый релиз, в котором `cozypkg` проверяет подпись репозитория.
- Чтобы подключить репозиторий, нужны права администратора кластера Cozystack и программа `flux`, которую вызывает `cozypkg`. Как её установить, рассказывает [документация Flux](https://fluxcd.io/flux/installation/#install-the-flux-cli). Чтобы заказать приложение, нужен kubeconfig тенанта или роль `super-admin` в нём. Роли `admin` доступны только приложения из состава Cozystack.
- Для Griot в том же тенанте нужен кластер, созданный приложением Kubernetes из состава Cozystack, и класс хранения в этом кластере. Griot запрашивает в нём 0,1 CPU и 256 МиБ памяти, может занять до 1 ГиБ и создаёт том на 10 ГиБ.
- Для музея в квоте тенанта нужны 0,2 CPU и 128 МиБ памяти, а если вы хотите его опубликовать, то и доменное имя. Нода скачивает образ объёмом 460 МБ, на диске он занимает около 1 ГБ.
- Для справочника в квоте тенанта нужны 0,1 CPU и 64 МиБ памяти.

### Где взять cozypkg

Linux, amd64 (для arm64 замените `amd64` во всех именах):

```bash
curl -fsSLO https://github.com/cozystack/cozystack/releases/download/v1.8.1/cozypkg-linux-amd64.tar.gz
curl -fsSLO https://github.com/cozystack/cozystack/releases/download/v1.8.1/cozypkg-checksums.txt
sha256sum --check --ignore-missing cozypkg-checksums.txt
tar -xzf cozypkg-linux-amd64.tar.gz cozypkg
sudo install cozypkg /usr/local/bin/
```

macOS с процессором Apple (для Intel замените `arm64` на `amd64`):

```bash
curl -fsSLO https://github.com/cozystack/cozystack/releases/download/v1.8.1/cozypkg-darwin-arm64.tar.gz
curl -fsSLO https://github.com/cozystack/cozystack/releases/download/v1.8.1/cozypkg-checksums.txt
shasum -a 256 --check --ignore-missing cozypkg-checksums.txt
tar -xzf cozypkg-darwin-arm64.tar.gz cozypkg
sudo install cozypkg /usr/local/bin/
```

### Администратору: подключить репозиторий

```bash
cozypkg tap oci://ghcr.io/sankofa-media/sankofa/catalog:v0.1.1
```

Эта команда подключает репозиторий. После неё создайте `Package`, и приложения станут доступны тенантам:

```bash
kubectl apply -f - <<EOF
apiVersion: cozystack.io/v1alpha1
kind: Package
metadata:
  name: sankofa.apps
spec:
  variant: default
EOF
```

Команда `cozypkg add sankofa.apps` делает то же самое, но задаёт вопросы в терминале. Сначала она спрашивает, какой вариант взять; вариант один, поэтому нажмите Enter.

`cozypkg` 1.8.1 может спросить и о пакетах самой платформы, которые этому каталогу не нужны, например о `cozystack.keycloak`, и по нажатию Enter установит их. Если вы увидели такой вопрос, нажмите Ctrl-C: до последнего ответа ничего не создаётся. С манифестом `Package` вопросов не будет.

Приложения готовы к заказу, когда эта команда выводит три строки:

```bash
kubectl get applicationdefinitions | grep sankofa
```

После этого API-сервер Cozystack перезапускается, чтобы узнать о новых видах объектов; это занимает до трёх минут. Пока он не закончил, заказ может получить ответ `no matches for kind`. Дождитесь окончания:

```bash
until kubectl api-resources --api-group=apps.cozystack.io 2>/dev/null | grep sankofa; do sleep 5; done
kubectl -n cozy-system rollout status deployment/cozystack-api
```

### Тенанту: заказать музей

Откройте в каталоге панели категорию **Art and Culture**, выберите **Sankofa**, дайте приложению имя и заполните поле `host`.

То же самое манифестом, для тенанта с именем `example`:

```yaml
apiVersion: apps.cozystack.io/v1alpha1
kind: Sankofa
metadata:
  name: demo
  namespace: tenant-example
spec:
  host: museum.example.org
```

Доменное имя должно указывать на ingress тенанта, сертификат выпустит cert-manager. Адрес, который вы задали, появится на страницах, в карте сайта и в лентах.

Если `host` не задан, у музея есть только Service, и открыть его можно со своего компьютера:

```bash
kubectl -n tenant-example wait deployment/sankofa-museum-demo --for=condition=Available --timeout=10m
kubectl -n tenant-example port-forward service/sankofa-museum-demo 8080:80
```

Чтобы перенаправить порт, здесь и дальше нужны права администратора платформы: ролям тенанта это не разрешено.

После этого музей открывается по адресу http://127.0.0.1:8080.

| Параметр | По умолчанию | Что он значит |
|---|---|---|
| `host` | пусто | Доменное имя вашего музея. Если оно не задано, создаётся только Service. |
| `tls` | `true` | Запросить у cert-manager сертификат для этого имени. |
| `ingressClassName` | класс тенанта | Класс Ingress. |
| `clusterIssuer` | издатель платформы | ClusterIssuer для cert-manager. |
| `replicas` | `1` | От 1 до 10. |
| `resources` | 10m и 32Mi, предел 200m и 128Mi | Запросы и пределы ресурсов. |
| `image` | образ этого релиза | [Ваш собственный образ](#собственный-образ). |

### Тенанту: заказать Griot

Откройте в каталоге панели категорию **Art and Culture**, выберите **Sankofa Griot**, дайте приложению имя и укажите в поле `cluster` имя своего кластера Kubernetes.

То же самое манифестом, для тенанта `example` и кластера `my-cluster`:

```yaml
apiVersion: apps.cozystack.io/v1alpha1
kind: SankofaGriot
metadata:
  name: demo
  namespace: tenant-example
spec:
  cluster: my-cluster
```

| Параметр | По умолчанию | Что он значит |
|---|---|---|
| `cluster` | обязателен | Имя кластера Kubernetes в этом тенанте. |
| `size` | `10Gi` | Размер тома с памятью в том кластере. |
| `storageClass` | класс по умолчанию | Класс хранения в том кластере. |
| `maxAge` | `720h` | Изменения старше этого срока забываются. Последнее состояние каждого объекта остаётся. |
| `tombstoneTTL` | `2160h` | По истечении этого срока удалённые объекты забываются полностью. |
| `excludeNamespaces` | нет | Неймспейсы, которые запоминать не нужно. |

Память у кластера одна, поэтому для каждого кластера заказывайте Griot один раз. Он готов, когда API кластера сообщает о памяти. Выполните эту команду с kubeconfig того кластера:

```bash
kubectl wait apiservice v1alpha1.history.sankofa.kuberoot.dev --for=condition=Available --timeout=5m
```

Теперь [удалите что-нибудь и верните обратно](#удалить-и-вернуть).

### Тенанту: заказать справочник

```yaml
apiVersion: apps.cozystack.io/v1alpha1
kind: SankofaHandbook
metadata:
  name: demo
  namespace: tenant-example
spec: {}
```

Настраивать его не нужно. Откройте его со своего компьютера:

```bash
kubectl -n tenant-example port-forward service/sankofa-handbook-demo 8080:80
```

После этого справочник открывается по адресу http://127.0.0.1:8080. Чтобы опубликовать его, укажите в `host` имя, которое ведёт на ingress тенанта; сертификат выпустит cert-manager.

### Обновить и удалить

Чтобы обновить приложения, администратор выполняет `cozypkg tap` с новой версией.

Тенант удаляет заказ в панели или командой:

```bash
kubectl -n tenant-example delete sankofas.apps.cozystack.io demo
kubectl -n tenant-example delete sankofagriots.apps.cozystack.io demo
```

От музея остаётся только Secret с сертификатом, если вы задавали `host`. Том с памятью остаётся в вашем кластере Kubernetes, в неймспейсе `sankofa-griot-demo`, и новый заказ с тем же именем продолжит эту память. Если она больше не нужна, удалите неймспейс. Администратор убирает приложения из каталога так:

```bash
cozypkg del sankofa.apps
cozypkg untap sankofa.apps
```

Сначала удалите заказы: после этих команд управлять ими будет некому.

## В любом Kubernetes

Понадобятся Helm 3.8 или новее и права администратора, а для Griot ещё и класс хранения по умолчанию.

### Музей

```bash
helm install museum oci://ghcr.io/sankofa-media/sankofa/charts/sankofa-museum --version 0.1.1 \
  --namespace museum --create-namespace --wait --timeout 10m
kubectl -n museum port-forward service/museum 8080:80
```

После этого музей открывается по адресу http://127.0.0.1:8080.

Чтобы его опубликовать, нужен ingress-контроллер. Этот пример рассчитан на контроллер с классом `nginx` и на cert-manager с ClusterIssuer по имени `letsencrypt`:

```bash
helm upgrade museum oci://ghcr.io/sankofa-media/sankofa/charts/sankofa-museum --version 0.1.1 \
  --namespace museum --wait \
  --set host=museum.example.org --set ingressClassName=nginx --set clusterIssuer=letsencrypt
```

Если cert-manager нет, добавьте `--set tls=false`, и музей будет работать по HTTP. Параметры те же, что в Cozystack.

Команда `helm uninstall museum --namespace museum` удаляет музей. Остаётся только Secret `museum-tls` с сертификатом.

### Griot

```bash
helm install griot oci://ghcr.io/sankofa-media/sankofa/charts/griot --version 0.1.1 \
  --namespace griot --create-namespace --wait
kubectl wait apiservice v1alpha1.history.sankofa.kuberoot.dev --for=condition=Available --timeout=5m
```

Griot читает все объекты кластера, но значений из Secret не хранит. Прошлое объекта может прочитать только тот, кому разрешено читать сам объект. Параметры и способ хранить память в PostgreSQL описаны в разделе [Running Griot](docs/griot.md#running-it).

Команда `helm uninstall griot --namespace griot` удаляет Griot, но оставляет том с памятью, и следующая установка её продолжит. Команда `kubectl delete namespace griot` удаляет и том.

### Удалить и вернуть

Сначала установите команду `sankofa`, [как описано ниже](#на-своём-компьютере). Затем выполните:

```bash
kubectl create namespace shop
kubectl -n shop create deployment web --image=registry.k8s.io/pause:3.10
kubectl -n shop scale deployment web --replicas=2
sleep 5
kubectl -n shop delete deployment web
sleep 5
sankofa -n shop tell deployment/web
sankofa -n shop fetch deployment/web
kubectl -n shop get deployment web
```

Команда `tell` рассказывает жизнь деплоймента от рождения до смерти. Команда `fetch` создаёт его заново таким, каким он был в последний раз, с двумя репликами.

### Справочник

```bash
helm install sankofa-handbook oci://ghcr.io/sankofa-media/sankofa/charts/sankofa-handbook --version 0.1.1 \
  --namespace sankofa-docs --create-namespace --wait
kubectl -n sankofa-docs port-forward service/sankofa-handbook 8080:80
```

После этого справочник открывается по адресу http://127.0.0.1:8080.

### Собственный образ

Из клона этого репозитория можно собрать такое же издание музея:

```bash
docker buildx build -f web/Dockerfile --build-arg EDITION=open \
  --build-arg SITE_URL=https://sankofa.example.org -t registry.example.org/museum:1 --push .
```

Адрес `https://sankofa.example.org` не меняйте: чарт заменяет его вашим. Затем укажите имя образа в параметре `image`. Какие изображения и записи могут войти в открытое издание, описывает [web/open.yaml](web/open.yaml); если у файла не записана лицензия, сборка останавливается.

### Все аддоны

Эти команды устанавливают Griot вместе со всем остальным в неймспейс `sankofa-system`. Выберите либо их, либо чарт из раздела выше: вместе они не работают.

```bash
base=https://raw.githubusercontent.com/sankofa-media/sankofa/41a676c7176f47c1b0d30b80c8355f9a8f6bf887/deploy
kubectl apply -f $base/crds/sankofa.kuberoot.dev_cards.yaml \
  -f $base/crds/sankofa.kuberoot.dev_quests.yaml -f $base/crds/sankofa.kuberoot.dev_kgotlas.yaml
curl -fsSL $base/griot.yaml \
  | sed 's#GRIOT_IMAGE#ghcr.io/sankofa-media/sankofa/griot@sha256:6776ed7879e793d9625b72fcd9f7c1a4c92c9ba12281d106e711f4e91f85e3c8#' \
  | kubectl apply -f -
kubectl -n sankofa-system rollout status deployment/griot --timeout=5m
kubectl wait apiservice v1alpha1.history.sankofa.kuberoot.dev --for=condition=Available --timeout=5m
kubectl apply -f $base/webhooks.yaml
kubectl wait validatingwebhookconfiguration/sankofa-validating --timeout=2m \
  --for=jsonpath='{.webhooks[0].clientConfig.caBundle}'
```

Последняя команда ждёт, пока Griot запишет свой сертификат в вебхуки. Карточки Griot приносит с собой и сам создаёт их в кластере. Прочитайте одну из них:

```bash
sankofa dict bridgetower --plain
```

Защитите неймспейс и убедитесь, что без совета его не удалить:

```bash
kubectl create namespace library
kubectl label namespace library sankofa.kuberoot.dev/kgotla=protected
kubectl delete namespace library
```

Пока Griot не работает, объекты с этой меткой удалить нельзя вообще. Чтобы удалить неймспейс без совета, снимите с него метку.

Чтобы удалить всё, начните с вебхуков:

```bash
kubectl delete -f $base/webhooks.yaml
kubectl delete -f $base/griot.yaml
kubectl delete -f $base/crds/sankofa.kuberoot.dev_cards.yaml \
  -f $base/crds/sankofa.kuberoot.dev_quests.yaml -f $base/crds/sankofa.kuberoot.dev_kgotlas.yaml
```

Эти команды удаляют и том с памятью.

## На своём компьютере

В Linux с Docker достаньте команду `sankofa` из её образа, он есть для amd64 и arm64:

```bash
container=$(docker create ghcr.io/sankofa-media/sankofa/sankofa:catalog-v0.1.1)
docker cp "$container:/usr/local/bin/service" sankofa
docker rm "$container"
sudo install sankofa /usr/local/bin/
```

В macOS или без Docker соберите её с помощью [Go](https://go.dev/dl/) 1.26.12 или новее. При этом скачивается весь репозиторий, около 200 МБ:

```bash
go install github.com/sankofa-media/sankofa/cmd/sankofa@catalog-v0.1.1
```

Словарь работает и без кластера, из клона этого репозитория: `sankofa --content content/cards dict`.

Команды из раздела о любом Kubernetes работают без изменений и в кластере, который создан командой `kind create cluster`.

## Если что-то не работает

**Под музея несколько минут остаётся в состоянии `ContainerCreating`.** Нода ещё скачивает образ. Как далеко она продвинулась, показывает эта команда:

```bash
kubectl -n museum describe pod -l app.kubernetes.io/instance=museum
```

**Под Griot остаётся в состоянии `Pending`.** Для его тома не нашлось класса хранения. Первая команда это покажет, а вторая перечислит классы, которые есть в кластере:

```bash
kubectl -n griot get events --field-selector type=Warning
kubectl get storageclass
```

Укажите класс: для чарта это `--set store.sqlite.storageClass=...`, а для заказа в Cozystack — параметр `storageClass`.

**Ошибка `invalid ownership metadata`, в которой назван `v1alpha1.history.sankofa.kuberoot.dev`.** В этом кластере уже есть Griot, установленный под другим именем. В Cozystack текст ошибки виден в релизе:

```bash
kubectl -n tenant-example get helmrelease sankofa-griot-demo-cluster
```

Удалите один из двух.

**Заказ в Cozystack не продвигается, а `kubernetes-my-cluster-admin-kubeconfig` не найден.** В тенанте нет кластера Kubernetes с таким именем, или он ещё создаётся. Список кластеров выводит эта команда:

```bash
kubectl -n tenant-example get kuberneteses.apps.cozystack.io
```

**Команда `sankofa tell` ничего не знает об объекте.** Griot помнит то, что видел с момента установки. Объектов, удалённых раньше, в его памяти нет.
