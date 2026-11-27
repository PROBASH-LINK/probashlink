-- Central qxuxaymcsrjpzjserwzd. Exact completed 39-contract release only. Requires change-window approval.
-- Stop API traffic to these RPCs and drain in-flight requests before executing this transaction.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
set local search_path=pg_catalog;
do $guard$ declare item record; fn oid; begin
 for item in select * from (values ('public.s18_workflow_read(text, text, text, text, text, integer, integer, uuid)','0ba95a46f30b00d0aa05cd0a304dcb5c098a50bbac851a4faff85a0e35035cc0'),
('public.s18_workflow_action(text, text, jsonb)','8a96a1a8f859fd193b7da0d7724253b141468a81fa5ccd4635a5c63fef2cebfa'),
('public.s17_audit_read(text, text, date, date, uuid, text, text, text, text, text, timestamp with time zone, text, integer)','0c985e768b7ca347b9006bd7d3ccaf0244d7f5c36e8e1d694c349b17d3802c02'),
('public.s17_audit_export(text, text, date, date, uuid, text, text, text, text, text, uuid, boolean)','b09fe1889e5317fd3efab030fa4e2906f07ddf0fb45b40fea62f3fc29761b318'),
('public.s16_marketing_workspace(text, text, text, text, integer, integer)','cbda2d44db24cece5dcbb72c20ae54910d43851428e63ed4e77b346db9570c3d'),
('public.s16_marketing_update(text, text, bigint, text, text, text, boolean)','f0f78b61a5a3f61d842fcab16c967be88089414e4294bad43cbfcc8ab856d48f'),
('public.s16_marketing_detail(text, text, bigint)','7139db17c3ddff3b320e324268a3c11bb4b764ea4ba8cfc550c5914c6b1f438c'),
('public.s16_marketing_context()','a7cc19150429b8d8fdf5138044ebdd04dd7a4ee48e039edb076d0d26cfe339dd'),
('public.s16_marketing_channel(text, text, text, text, integer, integer)','19ef65cc3fedc7fd5e8d80c2340128427709ee8c4780ced4fdf612e7ae32d111'),
('public.s15_staff_workspace(text, text, text, text, text, integer, integer)','1c446ddeeb518fc4efaf3c5a183eeb9cfe13033ef6a222144929e1a72f4df6ca'),
('public.s15_staff_workflow_update(text, text, text, bigint, text, text, boolean)','395ecc75dacc680cfd3f25cadb95e77551d870ea93856ea18f6c9d5eac72b440'),
('public.s15_staff_workflow_options(text, text, text, bigint)','622bfe54e25107b122d9871738be8ee959c492bebbf476b84a24db269bfc7d48'),
('public.s15_staff_task_status(text, text, bigint, text, text, bigint, boolean)','622d6b334c9b130f9f2dffba641f6d212ea85805761e286f1a68a66522f52694'),
('public.s15_staff_task_followup(text, text, bigint, timestamp with time zone, text, bigint, boolean)','f98e12fef442ef1f730c158274d7c795baa39a4b6c04de6008b2a1314973fef2'),
('public.s15_staff_receipt_options(text, text, text, integer, integer)','ac920041d1532b8a44a927109a106e0eea6eadfc98d07a8b12b2b24b2cccdf85'),
('public.s15_staff_receipt_create(text, text, bigint, uuid, uuid, text, text, boolean)','e59774300c4709d2c89e04c5100e51103fde3efa1e8d132bc66c091a54101e07'),
('public.s15_staff_document(text, text, bigint)','3dcbd4a7bebedd4e0c810447e3fcdb3c3a4196d84f1bdfb8788aba0ddfc10857'),
('public.s15_staff_context()','74c3eb861a93f5d89c4ec8707364f3d028208490da21291d528ffe135df2d7a8'),
('public.s14_my_invitations()','60ecf5da900567752f881068c137633bc867c7230ddc4996bb2e7b1f85350999'),
('public.s14_answer_invitation(uuid, boolean, boolean)','a27a881a751c549d69a0c2b1fae211a433c08261f7d092d18ac89c1b8690fc4c'),
('public.s14_agency_workspace(text, text, text, text, integer, integer)','39064cb1099b533edfbb00e4b06242a4348a8f34b89db612d06f0cb7b8ea1ca7'),
('public.s14_agency_task_status(text, bigint, text, text, bigint, boolean)','8d5b4a23b563718344e6262d094e5c131f95394528a74e5edf1467311c5c0eda'),
('public.s14_agency_staff_member(text, bigint)','e42fdf7cd4f3c0dd756f6850a104c683c4cdf1ab4c7648579694a9bed28da06d'),
('public.s14_agency_staff_access(text, bigint, text, text, text[], text, boolean)','6f83cd04e9d56c1e06c0ce9fd5771fe1e5205872eefed646101bd65f6ba509e8'),
('public.s14_agency_invite(text, bigint, text, text, boolean)','71486cbaae48383e5e562bc0b5d624276cdfbe7177bc8e78eba8c4323b68ec41'),
('public.s14_agency_context()','cb6a13455c87ec6a85822277f3b8556899dd604cb176e228e8b39cf45af0e78e'),
('public.s13_central_task_status(text, bigint, text, text, bigint, boolean)','a5b3698812aa1643ee9f68f10057c53e0b59e679a5cc9cbb17d8fbb4bdc5853c'),
('public.s13_central_section(text, text, text, text, integer, integer)','68055993c1930e44007f524c19253c6a136fe9212c1867a59f0a2c2888ba4b16'),
('public.s13_central_agencies()','d66b14ed1a9072fe84a9d2a812695ea9214ea41906c0401fb03fa606da5dd0d5'),
('public.s12_set_user_grant(uuid, text, text, text, text[], timestamp with time zone, text, boolean)','b5356c8bcc6ae16df6203b3843b62c3af4cc3a911b60db1e07ab0ca4dd0977e0'),
('public.s12_set_agency_access(text, text, text, boolean)','feee67617d5bc97c0e7bfa50039ce29827e805a9923b41323f236cd9a8e2fd23'),
('public.s12_master_users(text, integer, integer)','2eb01291c42ab394bc9c500796a83811a553b6d95edd38c53e320f1242979e92'),
('public.s12_master_user(uuid)','f96625ac9aa572e17a9098c4731f0fbaec53b296243d18fa137abf2647977b15'),
('public.s12_master_overview()','16487883ac3f1467a91539fc71d0d22a7556ffea819436303a9f4371aa030abd'),
('public.s12_master_agencies(text, integer, integer)','d3c9774539e6fc27f57490e6f2078aae98bf4e440b8a54e7d12f9e55e6d9917a'),
('public.s12_master_activity(integer, integer)','d1db3d956b762698b7917ad7d4d426e5045ad891f6336363b1242cbae22e239d'),
('public.s11_set_platform_master(uuid, text, timestamp with time zone, boolean)','b9e8c27a563a0b595c5b3e2007f48486c1140a2edeb37e739eadd6ff66b83a4f'),
('public.s11_set_agency_grant(uuid, text, text, text, text[], timestamp with time zone, boolean)','e26a6621a16a490c12c4c422ffe4ae9546ef9ace547f89428864369beb179d5e'),
('public.s11_access_context()','14c16a2090f600c4abd871241a2e14d4f82854c3c73f34863e943ecc8389f4ad')) as v(identity, expected) loop
   fn:=to_regprocedure(item.identity);
   if fn is null or (select encode(sha256(convert_to(replace(pg_get_functiondef(fn),chr(13)||chr(10),chr(10)),'UTF8')),'hex'))<>item.expected
    or has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('service_role',fn,'EXECUTE')
    or exists(select from pg_proc p, lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=fn and a.grantee=0 and a.privilege_type='EXECUTE')
    or has_function_privilege('authenticated',fn,'EXECUTE') is distinct from true
   then raise exception 'Unexpected definition or grants on %',item.identity; end if;
   execute format('REVOKE EXECUTE ON FUNCTION %s FROM authenticated',fn::regprocedure);
   if has_function_privilege('authenticated',fn,'EXECUTE') is distinct from false then raise exception 'Inherited grant or unsuccessful change on %',item.identity; end if;
 end loop; end $guard$;
notify pgrst,'reload schema';
commit;
