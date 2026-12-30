# Dark Forest 第 1 局 · BSC 主网

World [0xBd330f0C3A7Bc0Dd61Ab7F51c1923e8606731d57](https://bscscan.com/address/0xBd330f0C3A7Bc0Dd61Ab7F51c1923e8606731d57#code)，从区块 142315609 开始索引。[交易](https://bscscan.com/tx/0xe59c98beb40ee2dc1163170753250fa532aa1e2490ed68c66f2ef4df2961e897)。

部署者和初始管理员均为 [0x78C2aF38330C5b41Ae7946A313e43cDCEEaf8611](https://bscscan.com/address/0x78C2aF38330C5b41Ae7946A313e43cDCEEaf8611#code)。初始化结束时游戏暂停在 tick 0，未创建或绑定积分池。主网状态取样于区块 142317383，后续操作以链上状态为准。

部署共 387 笔成功交易，使用 331920793 Gas，实际支出 0.01659603965 BNB。费用不含工厂、白名单、建池、绑定及开局。

[地址和代码摘要](contracts.json) · [逐笔交易](transactions.csv) · [系统注册表](systems.json) · [初始化快照](state.json)

## 本次部署

共 45 个新地址，运行时代码均与部署前分叉相符。BscScan 精确验证 41 个。四个 BlsKeyData 地址由构造函数直接返回 0x00 和验证密钥拼接的数据。BscScan 的常规运行时代码比对未通过。已独立复编构造代码，核对父合约创建交易、四个地址和完整链上字节，详见[验证密钥核对记录](bls-data.json)。正式证明包采用单机初始化。

合约源码基于 develop 的 eeb3e4efc3ec9d9747e07e36c8bfc788f4c4eb63，另将配置中的矿池工厂更新为 V3。Solidity 0.8.24，Cancun。游戏合约优化器运行 1500 次，MUD World 运行 3000 次。

| 合约 | 主网地址 | 创建 | 核验 |
|---|---|---|---|
| World | [0xBd330f0C3A7Bc0Dd61Ab7F51c1923e8606731d57](https://bscscan.com/address/0xBd330f0C3A7Bc0Dd61Ab7F51c1923e8606731d57#code) | [交易](https://bscscan.com/tx/0xe59c98beb40ee2dc1163170753250fa532aa1e2490ed68c66f2ef4df2961e897) | BscScan 精确匹配 |
| PlanetUpgradeSystem | [0x09435A36fe053af203A3cf9e53cFA800b94d78f5](https://bscscan.com/address/0x09435A36fe053af203A3cf9e53cFA800b94d78f5#code) | [交易](https://bscscan.com/tx/0x5eb7a8514ac2bcd86cb9688e8f008cafb9f638ca9e122f2131b8428e15af9d6b) | BscScan 精确匹配 |
| MoveSystem | [0xcBCE96Af7Fc8F7D48cAe9Bbe15C278FdC5Cf67DB](https://bscscan.com/address/0xcBCE96Af7Fc8F7D48cAe9Bbe15C278FdC5Cf67DB#code) | [交易](https://bscscan.com/tx/0xbcd43aba4c8baeb5e785f596918ff123ac13b1bb20e3486b6e67cdd8bb492c3f) | BscScan 精确匹配 |
| PlanetWithdrawSilverSystem | [0xa20c893d732D54C9B65132C75fea76f8f2045ec9](https://bscscan.com/address/0xa20c893d732D54C9B65132C75fea76f8f2045ec9#code) | [交易](https://bscscan.com/tx/0x25397ed0c2c6a0002191104528166762071a3a0ce5c841b42fca012e9cf1cb48) | BscScan 精确匹配 |
| EffectSystem | [0xB1367AfbC70b5e56E1215975CeCF580aba2308b2](https://bscscan.com/address/0xB1367AfbC70b5e56E1215975CeCF580aba2308b2#code) | [交易](https://bscscan.com/tx/0xc333cbba2ebafdd8cbb9c80af4f1b0df261d698ecba2d385da259bef8017142f) | BscScan 精确匹配 |
| PlanetJunkSystem | [0xC3EBf821065b7E75021728Bf495bCb98b2C5b752](https://bscscan.com/address/0xC3EBf821065b7E75021728Bf495bCb98b2C5b752#code) | [交易](https://bscscan.com/tx/0x07535eb1df401c008551d6ad73a8ae9722363be16498c496174fb8a86d52020e) | BscScan 精确匹配 |
| PlanetRevealSystem | [0x109d664B63A2534a3f919EAf722af54FFd0864C3](https://bscscan.com/address/0x109d664B63A2534a3f919EAf722af54FFd0864C3#code) | [交易](https://bscscan.com/tx/0xd208c9b34363c692f3b1e416f9bc2c940a850679f62b53944e7f07ae0045601c) | BscScan 精确匹配 |
| PlanetWriteSystem | [0xb92Db897fFBD24980A96F2f5Df0F6809c6Df3328](https://bscscan.com/address/0xb92Db897fFBD24980A96F2f5Df0F6809c6Df3328#code) | [交易](https://bscscan.com/tx/0x65ab807c2652c752cfdf9111999ce638029e08af08447abfe765543d054c511a) | BscScan 精确匹配 |
| GuildSystem | [0xAf1d6a6894Bc74BD94862A12520A40941ab3a001](https://bscscan.com/address/0xAf1d6a6894Bc74BD94862A12520A40941ab3a001#code) | [交易](https://bscscan.com/tx/0x55d5aea0df051b1062f8f5bd465a3e53741829ad280800c6b7025c6e840d54e6) | BscScan 精确匹配 |
| DfDelegationControlSystem | [0x492950d5dB16b4718B8C094D939Cd79533DDE444](https://bscscan.com/address/0x492950d5dB16b4718B8C094D939Cd79533DDE444#code) | [交易](https://bscscan.com/tx/0x86780bd70acfb71a984da08be350f748333b1fde912e612268276947804ebf28) | BscScan 精确匹配 |
| ArtifactReadSystem | [0xc4734f833C247A93ca1b436fB20e6Babe66BCe6D](https://bscscan.com/address/0xc4734f833C247A93ca1b436fB20e6Babe66BCe6D#code) | [交易](https://bscscan.com/tx/0xa1818b5f6ee78f99d4f9e09e1e2770827389074307ef88bb293cabeafca94552) | BscScan 精确匹配 |
| ArtifactCreateSystem | [0x2cEb0F5bA09A660Be72409835e473D00bF756beE](https://bscscan.com/address/0x2cEb0F5bA09A660Be72409835e473D00bF756beE#code) | [交易](https://bscscan.com/tx/0x10736ded65113031c4323835ca9b20d8797d51720c9f604068a7a1cb0d0ca026) | BscScan 精确匹配 |
| PlayerSystem | [0x5DB8b11514015135ae260368702acb8F9107e642](https://bscscan.com/address/0x5DB8b11514015135ae260368702acb8F9107e642#code) | [交易](https://bscscan.com/tx/0x36ab6f48e9005d43d57be959216408e636e399fcd39e9d8dd5ca8db447c09f1b) | BscScan 精确匹配 |
| MoveLib | [0xf05c13e7aDb1A96FBDeeCFf39649C9B2eAB2948d](https://bscscan.com/address/0xf05c13e7aDb1A96FBDeeCFf39649C9B2eAB2948d#code) | [交易](https://bscscan.com/tx/0x1793e34a24606383b692e249afd13e4555fcd0eef2410bd5ac2f99252cb3473e) | BscScan 精确匹配 |
| AdminSystem | [0x101B27B1691b4bf542c4AFB2480F3D6515651a64](https://bscscan.com/address/0x101B27B1691b4bf542c4AFB2480F3D6515651a64#code) | [交易](https://bscscan.com/tx/0x853f41f478702ffb45f8250e55af640db18b800ec2c606bbf2492bf6be9ba7c0) | BscScan 精确匹配 |
| TickSystem | [0xF5244FB750b6F9396eA047539Fa5ab1a0c425EcD](https://bscscan.com/address/0xF5244FB750b6F9396eA047539Fa5ab1a0c425EcD#code) | [交易](https://bscscan.com/tx/0xb2c5020ed44b32c310dbdfe5a374e0d867b9176b97d224f73bf69c44299bfb0c) | BscScan 精确匹配 |
| ArtifactSystem | [0xe7B83789528f727Cbf709797c41D854CEF52419F](https://bscscan.com/address/0xe7B83789528f727Cbf709797c41D854CEF52419F#code) | [交易](https://bscscan.com/tx/0x498e691f23665eb8a2cd314f29bf291f7db5193d38f5b152dd384ca0421e0068) | BscScan 精确匹配 |
| PlanetEmojiSystem | [0xa072ABad17d2C991e000E351A64ed81592CA9b4A](https://bscscan.com/address/0xa072ABad17d2C991e000E351A64ed81592CA9b4A#code) | [交易](https://bscscan.com/tx/0xf48dbf3855e9db863280980eb564c93303d85d30f4f16828aa4b662e797679a8) | BscScan 精确匹配 |
| PlanetReadSystem | [0xFd22FE70351a3d7fc8F951153714BcDD8460192D](https://bscscan.com/address/0xFd22FE70351a3d7fc8F951153714BcDD8460192D#code) | [交易](https://bscscan.com/tx/0x41b0efa8f7aaaa04bb7141282f946ff8e9e229d5817f077be933a22a2d0e16c3) | BscScan 精确匹配 |
| DFUtils | [0xC6A733D8b0B6DF817daAD9442603DC4c08a056b0](https://bscscan.com/address/0xC6A733D8b0B6DF817daAD9442603DC4c08a056b0#code) | [交易](https://bscscan.com/tx/0x7f17c5906f7e94bf388d38a2cea550338dd4e1af040096e08a19e7987fd2ee4a) | BscScan 精确匹配 |
| WithdrawMaterialSystem | [0x3D879BD9cc59a25C0C8D3a8fBF48Ce8B3C102eFd](https://bscscan.com/address/0x3D879BD9cc59a25C0C8D3a8fBF48Ce8B3C102eFd#code) | [交易](https://bscscan.com/tx/0xc43e7c5d15d4b0f11a9c6dc872da50775fa219de07b5d8fd141a17973763a056) | BscScan 精确匹配 |
| InitializeSystem | [0xbDd1141800A44365fd6Df5565c50e7eCa7D62955](https://bscscan.com/address/0xbDd1141800A44365fd6Df5565c50e7eCa7D62955#code) | [交易](https://bscscan.com/tx/0xcb81d782a207cf2b9ad304ffc07ed6cc369921808a57d074085251314a64dba1) | BscScan 精确匹配 |
| GPTTokensSystem | [0x90Bba0F88B7EE25751b17154b4974E43b40dF638](https://bscscan.com/address/0x90Bba0F88B7EE25751b17154b4974E43b40dF638#code) | [交易](https://bscscan.com/tx/0xee62718b5444ddf7d15b57d36ecb46f8445c5696376e88d584026db64ea7073a) | BscScan 精确匹配 |
| ArtifactSettlement | [0x31d32e6952E9305A3a48368ca1Fc6a4726FcD659](https://bscscan.com/address/0x31d32e6952E9305A3a48368ca1Fc6a4726FcD659#code) | [交易](https://bscscan.com/tx/0x2bd4f795861cccc3adb63cc84193c16f6ab69dd2dffac6c7df7bbd0f6dc54af0) | BscScan 精确匹配 |
| VerifySystem | [0x0603eFddcc52DF8fde084Cc886A412375bdAC944](https://bscscan.com/address/0x0603eFddcc52DF8fde084Cc886A412375bdAC944#code) | [交易](https://bscscan.com/tx/0x75bc6fbcb5a9de2fd3e1d3aad34743e7b123bd13cafb0c0cfd1c3f6333ca1bf3) | BscScan 精确匹配 |
| BlsSeasonVerifier | [0xE9df57A3107F1B896803fc4cfCf00C1F90e3F814](https://bscscan.com/address/0xE9df57A3107F1B896803fc4cfCf00C1F90e3F814#code) | [交易](https://bscscan.com/tx/0x98ef986b53206e105f33d7345c30cf7ce797eb7831573f2a79235939887a4677) | BscScan 精确匹配 |
| BlsKeyData (init) | [0x525B36D930e8121217f88e2737398c581A95a4cd](https://bscscan.com/address/0x525B36D930e8121217f88e2737398c581A95a4cd#code) | [交易](https://bscscan.com/tx/0x98ef986b53206e105f33d7345c30cf7ce797eb7831573f2a79235939887a4677) | 数据逐字节匹配 |
| BlsKeyData (move) | [0x7e418d2d45d1B91046C0cf78aEA18039f6f56AeE](https://bscscan.com/address/0x7e418d2d45d1B91046C0cf78aEA18039f6f56AeE#code) | [交易](https://bscscan.com/tx/0x98ef986b53206e105f33d7345c30cf7ce797eb7831573f2a79235939887a4677) | 数据逐字节匹配 |
| BlsKeyData (reveal) | [0xE71Ada346a142397e8eFF78a3F7C424cbc85F52e](https://bscscan.com/address/0xE71Ada346a142397e8eFF78a3F7C424cbc85F52e#code) | [交易](https://bscscan.com/tx/0x98ef986b53206e105f33d7345c30cf7ce797eb7831573f2a79235939887a4677) | 数据逐字节匹配 |
| BlsKeyData (biomebase) | [0xEC54Af8D0E5D55466e08D9A44F20BFDEc8536F77](https://bscscan.com/address/0xEC54Af8D0E5D55466e08D9A44F20BFDEc8536F77#code) | [交易](https://bscscan.com/tx/0x98ef986b53206e105f33d7345c30cf7ce797eb7831573f2a79235939887a4677) | 数据逐字节匹配 |
| ArtifactPortalSystem | [0xBbB5F0C4a453841482a24A0f90F4d1F556427f9f](https://bscscan.com/address/0xBbB5F0C4a453841482a24A0f90F4d1F556427f9f#code) | [交易](https://bscscan.com/tx/0xa5d95533aa778385d63505762fe1cb6da0c3003e88015a03a86bd2198c592376) | BscScan 精确匹配 |
| ArtifactNFT | [0xD5Af92AE067Af95f76D54aa159fE1CA133DfB2fA](https://bscscan.com/address/0xD5Af92AE067Af95f76D54aa159fE1CA133DfB2fA#code) | [交易](https://bscscan.com/tx/0x632ce9c1f89795222ca83e67731ef001381cbda92d038cde49671cc7466d73a3) | BscScan 精确匹配 |
| BuySilverSystem | [0xfD503170Ac4108075979778376Ba5C2c9394FE6c](https://bscscan.com/address/0xfD503170Ac4108075979778376Ba5C2c9394FE6c#code) | [交易](https://bscscan.com/tx/0x19df47edf8d4700db09525045d777d7c69f5f44eac4fbe2233371e7283b78872) | BscScan 精确匹配 |
| ArtifactMarket | [0x08BA5beDedFA957ac957f89E7C1D5AB8763abb70](https://bscscan.com/address/0x08BA5beDedFA957ac957f89E7C1D5AB8763abb70#code) | [交易](https://bscscan.com/tx/0xdeaa6b12b38e817560484d368673eab9739574c3fc69cef4641e28a7e1ee6493) | BscScan 精确匹配 |
| AiproNftStake | [0xfd1b13F99119f516bDB06249453Eb121068F2467](https://bscscan.com/address/0xfd1b13F99119f516bDB06249453Eb121068F2467#code) | [交易](https://bscscan.com/tx/0x2c4af91b28bc110398c7dcdc7ab7e8022df09eafd623edc19db74305a5441e95) | BscScan 精确匹配 |
| ArtifactInstallModule | [0x22F91C594AE8c55772003A9290bE9F2178aab680](https://bscscan.com/address/0x22F91C594AE8c55772003A9290bE9F2178aab680#code) | [交易](https://bscscan.com/tx/0xed6dec0ef572c0a17f0e1c8f20dc5beafe0978428fc4803a2ca77e5682a82274) | BscScan 精确匹配 |
| CannonInstallLibrary | [0x178a840eFdd28532c61b03821a7CAa9Ac7EC78e4](https://bscscan.com/address/0x178a840eFdd28532c61b03821a7CAa9Ac7EC78e4#code) | [交易](https://bscscan.com/tx/0xa695220f59add026bcc6d1064d527e310f176d33efa5c5957745ec7f0d0fdcc2) | BscScan 精确匹配 |
| CannonSystem | [0xf3483197134b9Dcd11Aa2Ce11c1f0c74C28AdD7C](https://bscscan.com/address/0xf3483197134b9Dcd11Aa2Ce11c1f0c74C28AdD7C#code) | [交易](https://bscscan.com/tx/0x6f03e9fe9af30daa2284f66e841e3423ed4977f793010287825d2245516b7e8c) | BscScan 精确匹配 |
| WormholeSystem | [0x6E53C9EAE5001Afa106E3257a63b7f64928D1743](https://bscscan.com/address/0x6E53C9EAE5001Afa106E3257a63b7f64928D1743#code) | [交易](https://bscscan.com/tx/0x3bc22159c65499516ca500af4a3cc7115122162fb6f4219827f775adfc32c7c9) | BscScan 精确匹配 |
| WormholeInstallLibrary | [0xdE91FEb3039B9B7834B177179d7aA96045649A66](https://bscscan.com/address/0xdE91FEb3039B9B7834B177179d7aA96045649A66#code) | [交易](https://bscscan.com/tx/0xadf2d840a975bf1f8e73cb31fb09036063bc46b5e1787fa89c92c88979d22e4f) | BscScan 精确匹配 |
| BloomFilterInstallLibrary | [0x9316e2AEd002ED728836a55dBBf2bE3AcD42f901](https://bscscan.com/address/0x9316e2AEd002ED728836a55dBBf2bE3AcD42f901#code) | [交易](https://bscscan.com/tx/0x8bb410f4eaf8e4602f7511faf2a59c3fdaf35a685c46e047b122629a5246155a) | BscScan 精确匹配 |
| BloomFilterSystem | [0xAe93C1Ee455FD419e72Dd239C303bC84990089c0](https://bscscan.com/address/0xAe93C1Ee455FD419e72Dd239C303bC84990089c0#code) | [交易](https://bscscan.com/tx/0xb4cb40e424dcb119877b64a24337d6bde48e417bf0edc31d00701e05b0856e35) | BscScan 精确匹配 |
| PinkBombSystem | [0xc949C981f5C0aB1a10F13A65d5552eA9aD045CF4](https://bscscan.com/address/0xc949C981f5C0aB1a10F13A65d5552eA9aD045CF4#code) | [交易](https://bscscan.com/tx/0x6ab3d64569e3525454b2daff38db3cc2fc1513846072093f542d794e7b79dc83) | BscScan 精确匹配 |
| PinkBombInstallLibrary | [0x77F289Fd890C4a64a5561a055925aE66a36Ff088](https://bscscan.com/address/0x77F289Fd890C4a64a5561a055925aE66a36Ff088#code) | [交易](https://bscscan.com/tx/0x8a8374d447ce5f334f3bf4610f3df0789cc652541f5a9ab081fb26036d5c9ad9) | BscScan 精确匹配 |
| StakeScoreSystem | [0x381b4FFe6b1fCfb919F2CAA52F9763dC02d3Cac3](https://bscscan.com/address/0x381b4FFe6b1fCfb919F2CAA52F9763dC02d3Cac3#code) | [交易](https://bscscan.com/tx/0xc4e4ecd0efdfdc48baa276638b97124e14469927c6e081a3869ac4f4a9dafdb2) | BscScan 精确匹配 |

## 复用的 MUD 合约

| 合约 | 主网地址 |
|---|---|
| AccessManagementSystem | [0x73E872DCf77241b6d2AFE4169Ac27f9D31767292](https://bscscan.com/address/0x73E872DCf77241b6d2AFE4169Ac27f9D31767292#code) |
| BalanceTransferSystem | [0x50418155710200D0266E683A93209Aa60501b7B3](https://bscscan.com/address/0x50418155710200D0266E683A93209Aa60501b7B3#code) |
| BatchCallSystem | [0x2aAC36425e74ff6c0778da582C55176394A067B0](https://bscscan.com/address/0x2aAC36425e74ff6c0778da582C55176394A067B0#code) |
| RegistrationSystem | [0x047F80b91559887aB304519858C0BcE90F2a00A6](https://bscscan.com/address/0x047F80b91559887aB304519858C0BcE90F2a00A6#code) |
| CallWithSignatureSystem | [0x3381d30ec2b116cE996aB7c17852C3EA34Eb1823](https://bscscan.com/address/0x3381d30ec2b116cE996aB7c17852C3EA34Eb1823#code) |
| MetadataSystem | [0xBDB70930001e32533d1ADFa3B008962112F5fF95](https://bscscan.com/address/0xBDB70930001e32533d1ADFa3B008962112F5fF95#code) |
| WorldFactory | [0x8dC4168Dc8E582F0ef5aDbAB3C0873856682639B](https://bscscan.com/address/0x8dC4168Dc8E582F0ef5aDbAB3C0873856682639B#code) |

## Nutbox 接线

- V3 工厂 [0xca4F83fC1964545c3e8D658F5fa213e6428c0feE](https://bscscan.com/address/0xca4F83fC1964545c3e8D658F5fa213e6428c0feE#code)
- AIPRO 社区 [0x67DdB10B8F15a1D87a2237d9b51b97fc00e1FC7F](https://bscscan.com/address/0x67DdB10B8F15a1D87a2237d9b51b97fc00e1FC7F#code)
- AIPRO 代币 [0xfA81C13f979f0dff4A40B68c4aba147fA0723333](https://bscscan.com/address/0xfA81C13f979f0dff4A40B68c4aba147fA0723333#code)
- AIPRO NFT [0xe86c2E52A5Ebaf4afd18020834D5c771Aff59cDE](https://bscscan.com/address/0xe86c2E52A5Ebaf4afd18020834D5c771Aff59cDE#code)

### 第 1 局矿池已绑定

[矿池 0xd0fc74Ea4aFb4F003627D328390E41A47A449663](https://bscscan.com/address/0xd0fc74Ea4aFb4F003627D328390E41A47A449663) 由社区管理员在区块 142321510 [创建](https://bscscan.com/tx/0x43880b758ed99fcf46d97a75ccb07ac12ef519e8d31905127c07cbfa8412d48f)。按链上顺序，SPCXB LP、NVDAB LP、交易挖矿、AIPRO NFT、社交互动、Dark Forest 分别为 10%、20%、15%、25%、10%、20%。

游戏管理员在区块 142321746 [绑定矿池](https://bscscan.com/tx/0x5ace246674a6ae06d24dd000215389b0463648d490b95e8b72f33f486ef88ae7)，支出 0.0000065422 BNB。区块 142321993 复核双向绑定生效，游戏暂停在 tick 0。[建池和绑定记录](pool.json)
