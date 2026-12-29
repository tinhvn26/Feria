const COMMON_PASSWORD_WORDS = new Set(
  `
  a aa aaa abc abcd abcde abcdef abcdefg abcdefgh a1b2c3d q w qw qwe qwer qwert qwerty qwertyu
  qwertyui qwertyuiop asd asdf asdfg asdfgh asdfghjk asdfghjkl zxc zxcv zxcvb zxcvbn zxcvbnm
  qaz qazwsx qazwsxedc qaz2wsx qaz2wsx3edc qazxsw q2w3e q2w3e4r q2w3e4r5t q2w3e4r5t6y q1w2e3r
  q1w2e3r4t q1w2e3r4t5y
  pass password passwords passwd passw0rd p@ssword p@ssw0rd p@$$word p@$$w0rd pa$$word pa$$w0rd
  mypassword newpassword secret topsecret changeme letmein login welcome access default
  admin administrator root superuser sysadmin user username guest test tester testing demo
  hello helloworld iloveyou loveyou iloveu lovely love loveme forever freedom whatever nothing
  trustno trustnoone master superman batman spiderman ironman starwars pokemon naruto dragon
  monkey shadow sunshine princess angel flower butterfly chocolate cookie summer winter spring
  autumn football baseball basketball soccer liverpool arsenal chelsea barcelona realmadrid
  manchester juventus ronaldo messi michael jennifer jessica michelle ashley daniel charlie
  jordan thomas hunter killer computer internet samsung iphone google facebook youtube windows
  microsoft android ferrari mustang mercedes
  matkhau matkhaumoi matkhaucuatoi mk anhyeuem emyeuanh yeuem yeuanh anhnhoem emnhoanh toiyeuem
  toiyeuban yeuemnhieu yeuanhnhieu maiyeuem maiyeuanh maimaiyeuem mainhoem mottinhyeu tinhyeu
  tinhban conyeume conyeuba bameyeu bome giadinh hanhphuc mayman thanhcong khongbiet khongco
  khongnho khongcogi khongcopass saobang congchua hoangtu connguoi vietnam vietnamvodich
  toiyeuvietnam hanoi saigon saigondep hochiminh danang haiphong cantho nguyen tran le pham
  feria marketplace marketplate shop seller customer employer
  `
    .trim()
    .split(/\s+/),
);

export function isGuessablePassword(
  password: string,
  emailNormalized: string,
): boolean {
  const lower = password.toLowerCase();
  const word = trimToWord(lower);
  const emailWord = trimToWord(emailNormalized.split('@')[0]);
  return (
    /^[\d\s]+$/.test(lower) ||
    /^(.)\1+$/su.test(lower) ||
    lower === emailNormalized ||
    COMMON_PASSWORD_WORDS.has(word) ||
    (word !== '' && word === emailWord)
  );
}

function trimToWord(value: string): string {
  return value.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
}
