# Wiki Knowledge Navigator

日本語・英語Wikipediaを横断検索し、関連記事を3階層の3D知識マップとして探索するブラウザアプリです。GitHub Pages向けに配置済みです。

## GitHub Pagesで公開する手順

1. GitHubにサインインし、右上の **＋ → New repository** を選びます。
2. Repository nameを `wiki-knowledge-navigator` などにします。
3. 個人研究用ならRepositoryを **Private** にできます。ただし、**GitHub Pagesの公開サイトはPrivateリポジトリから作成しても、通常はインターネット上に公開されます**。秘密情報や個人情報を入力しないでください。
4. ZIPを展開し、中のファイル（`index.html`、`css`、`js`、`worker`など）をリポジトリの最上位にアップロードします。`knowledge-explorer`フォルダごと入れ子にしないでください。
5. GitHubリポジトリの **Settings → Pages** を開きます。
6. **Build and deployment** のSourceを **Deploy from a branch** にし、Branchを `main`、Folderを `/(root)` にしてSaveします。
7. 1～数分待つと、Settings → PagesにサイトURLが表示されます。そのURLを開けば利用できます。

GitHub Pagesを使えば、学校PCにPythonやNode.jsをインストールしたり、黒い画面でサーバーを起動したりする必要はありません。

## 利用できる機能

- 日本語・英語Wikipedia検索
- Three.jsによる3D知識マップ（WebGLが使えない場合は記事一覧を利用）
- 記事概要・Wikipedia原文へのリンク
- ブラウザ内への資料保存（LocalStorage）
- Cloudflare Workerを接続した場合のAI検索語拡張・AI研究アシスタント

## AI機能の設定（任意）

AIを使わない場合、Workerの設定は不要です。Wikipedia検索と3DマップはWorkerなしで利用できます。

AIを利用する場合は、`worker` フォルダのCloudflare Workerを別途デプロイし、各AIサービスのAPIキーをWorker Secretsとして設定してください。**APIキーをGitHubのファイル、HTML、JavaScriptに書かないでください。**

GitHub PagesのURLが `https://ユーザー名.github.io/リポジトリ名/` の場合、Workerの `ALLOWED_ORIGIN` にはOrigin部分だけ（`https://ユーザー名.github.io`）を設定します。CORSはアクセス認証ではありません。AI機能を個人専用にするなら、Cloudflare Access等の認証もWorker側に設定してください。

## 公開範囲について重要な注意

- GitHubリポジトリをPrivateにしても、GitHub Pagesのサイト自体は通常Publicです。
- 公開したくない研究メモ・個人情報・APIキーは入力・保存しないでください。
- LocalStorageの保存内容は、そのブラウザのその端末に残ります。GitHubに同期されません。
- 学校や組織のネットワークでGitHub Pages、Wikipedia、jsDelivr CDNへの接続が制限されている場合は、サイトを公開しても利用できないことがあります。学校のネットワーク制限を回避する方法ではありません。

## ローカル起動

Windowsでは `start_windows.bat` を利用できます。Python 3が必要です。GitHub Pagesを使う場合はローカル起動は不要です。
